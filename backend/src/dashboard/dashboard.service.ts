import { Injectable } from "@nestjs/common";
import { Prisma, StudentStatus } from "../generated/prisma/client";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { PrismaService } from "../prisma/prisma.service";

export type DashboardMetric =
  | { status: "available"; value: number }
  | { status: "not_connected" | "not_authorized"; value: null };

export interface DashboardActivity {
  id: string;
  person: string;
  action: string;
  subject: string;
  occurredAt: string;
  tone: "blue" | "green";
}

export interface DashboardSummary {
  metrics: {
    totalStudents: DashboardMetric;
    activeApplications: DashboardMetric;
    newEnquiries: DashboardMetric;
    visaApproved: DashboardMetric;
  };
  applicationOverview: {
    status: "not_connected";
  };
  recentActivity: {
    status: "available" | "not_authorized";
    activities: DashboardActivity[];
  };
}

const notConnectedMetric: DashboardMetric = {
  status: "not_connected",
  value: null,
};

const notAuthorizedMetric: DashboardMetric = {
  status: "not_authorized",
  value: null,
};

const activityDescriptions: Record<
  string,
  { action: string; subject: string; tone: DashboardActivity["tone"] }
> = {
  "student.created": {
    action: "created a student record",
    subject: "Student record",
    tone: "green",
  },
  "student.updated": {
    action: "updated a student record",
    subject: "Student record",
    tone: "blue",
  },
  "employee.created": {
    action: "created an employee account",
    subject: "Employee account",
    tone: "green",
  },
  "employee.profile_updated": {
    action: "updated an employee profile",
    subject: "Employee account",
    tone: "blue",
  },
  "employee.activated": {
    action: "activated an employee account",
    subject: "Employee account",
    tone: "green",
  },
  "employee.deactivated": {
    action: "deactivated an employee account",
    subject: "Employee account",
    tone: "blue",
  },
};

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary(user: AuthenticatedUser): Promise<DashboardSummary> {
    const canViewStudents = user.permissions.includes("students.view");
    const studentScope = this.getStudentScope(user);
    const studentMetrics = canViewStudents && studentScope
      ? await this.getStudentMetrics(user, studentScope)
      : {
          totalStudents: notAuthorizedMetric,
          newEnquiries: notAuthorizedMetric,
          visaApproved: notAuthorizedMetric,
        };

    const recentActivity = await this.getRecentActivity(user);

    return {
      metrics: {
        ...studentMetrics,
        activeApplications: notConnectedMetric,
      },
      applicationOverview: { status: "not_connected" },
      recentActivity,
    };
  }

  private async getStudentMetrics(
    user: AuthenticatedUser,
    scope: Prisma.StudentWhereInput,
  ): Promise<
    Pick<
      DashboardSummary["metrics"],
      "totalStudents" | "newEnquiries" | "visaApproved"
    >
  > {
    try {
      const counts = await this.prisma.student.groupBy({
        by: ["status"],
        where: {
          organizationId: user.organizationId,
          ...scope,
        },
        _count: { _all: true },
      });

      const total = counts.reduce((sum, item) => sum + item._count._all, 0);
      const countForStatus = (status: StudentStatus) =>
        counts.find((item) => item.status === status)?._count._all ?? 0;

      return {
        totalStudents: { status: "available", value: total },
        newEnquiries: {
          status: "available",
          value: countForStatus(StudentStatus.NEW_ENQUIRY),
        },
        visaApproved: {
          status: "available",
          value: countForStatus(StudentStatus.VISA_APPROVED),
        },
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2021"
      ) {
        return {
          totalStudents: notConnectedMetric,
          newEnquiries: notConnectedMetric,
          visaApproved: notConnectedMetric,
        };
      }

      throw error;
    }
  }

  private async getRecentActivity(
    user: AuthenticatedUser,
  ): Promise<DashboardSummary["recentActivity"]> {
    const canViewStudents = user.permissions.includes("students.view");
    const canViewEmployees = user.permissions.includes("employees.view");
    const accessibleEvents: Prisma.AuditLogWhereInput[] = [];

    const studentScope = this.getStudentScope(user);
    if (canViewStudents && studentScope) {
      const scopedStudents = await this.prisma.student.findMany({
        where: {
          organizationId: user.organizationId,
          ...studentScope,
        },
        select: { id: true },
      });
      accessibleEvents.push({
        entityType: "Student",
        action: { in: ["student.created", "student.updated"] },
        ...(scopedStudents.length > 0
          ? { entityId: { in: scopedStudents.map(({ id }) => id) } }
          : { entityId: { in: [] } }),
      });
    }
    const employeeScope = this.getEmployeeScope(user);
    if (canViewEmployees && employeeScope) {
      const scopedEmployees = await this.prisma.user.findMany({
        where: {
          organizationId: user.organizationId,
          ...employeeScope,
        },
        select: { id: true },
      });
      accessibleEvents.push({
        entityType: "User",
        action: {
          in: [
            "employee.created",
            "employee.profile_updated",
            "employee.activated",
            "employee.deactivated",
          ],
        },
        ...(scopedEmployees.length > 0
          ? { entityId: { in: scopedEmployees.map(({ id }) => id) } }
          : { entityId: { in: [] } }),
      });
    }

    if (accessibleEvents.length === 0) {
      return { status: "not_authorized", activities: [] };
    }

    const records = await this.prisma.auditLog.findMany({
      where: {
        organizationId: user.organizationId,
        OR: accessibleEvents,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 4,
      select: {
        id: true,
        action: true,
        createdAt: true,
        actor: { select: { firstName: true, lastName: true } },
      },
    });

    return {
      status: "available",
      activities: records.flatMap((record) => {
        const description = activityDescriptions[record.action];
        if (!description) return [];

        return [
          {
            id: record.id,
            person: record.actor
              ? `${record.actor.firstName} ${record.actor.lastName}`
              : "System",
            action: description.action,
            subject: description.subject,
            occurredAt: record.createdAt.toISOString(),
            tone: description.tone,
          },
        ];
      }),
    };
  }

  private getStudentScope(
    user: AuthenticatedUser,
  ): Prisma.StudentWhereInput | null {
    if (user.roles.some((role) => role.key === "admin")) {
      return {};
    }
    if (user.permissions.includes("students.view.all")) {
      return {};
    }
    if (user.permissions.includes("students.view.team")) {
      return {
        OR: [
          { assignedEmployeeId: user.id },
          {
            assignedEmployee: {
              is: { managerId: user.id },
            },
          },
        ],
      };
    }
    if (user.permissions.includes("students.view.assigned")) {
      return { assignedEmployeeId: user.id };
    }
    return null;
  }

  private getEmployeeScope(
    user: AuthenticatedUser,
  ): Prisma.UserWhereInput | null {
    if (user.roles.some((role) => role.key === "admin")) {
      return {};
    }
    if (user.permissions.includes("employees.view.all")) {
      return {};
    }
    if (user.permissions.includes("employees.view.team")) {
      return { managerId: user.id };
    }
    return null;
  }
}
