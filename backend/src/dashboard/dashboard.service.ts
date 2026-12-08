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
    const studentMetrics = canViewStudents
      ? await this.getStudentMetrics(user.organizationId)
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
    organizationId: string,
  ): Promise<
    Pick<
      DashboardSummary["metrics"],
      "totalStudents" | "newEnquiries" | "visaApproved"
    >
  > {
    try {
      const counts = await this.prisma.student.groupBy({
        by: ["status"],
        where: { organizationId },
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

    if (canViewStudents) {
      accessibleEvents.push({
        entityType: "Student",
        action: { in: ["student.created", "student.updated"] },
      });
    }
    if (canViewEmployees) {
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
}
