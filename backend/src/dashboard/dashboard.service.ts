import { Injectable } from "@nestjs/common";
import {
  Prisma,
  StudentStatus,
  TaskStatus,
  VisaStatus,
} from "../generated/prisma/client";
import { AccessScopeService } from "../auth/access-scope.service";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { PrismaService } from "../prisma/prisma.service";

export type DashboardMetric =
  | { status: "available"; value: number }
  | { status: "not_connected" | "not_authorized"; value: null };

export interface DashboardStatusSlice {
  status: string;
  count: number;
}

export interface DashboardDeadlineItem {
  id: string;
  applicationId: string;
  applicationReference: string;
  studentName: string;
  university: string;
  program: string;
  label: string;
  dueDate: string;
  status: string;
}

export interface DashboardTaskDueItem {
  id: string;
  title: string;
  category: string;
  priority: string;
  status: string;
  dueAt: string;
  isOverdue: boolean;
  linkedLabel: string | null;
}

export interface DashboardActivity {
  id: string;
  person: string;
  action: string;
  subject: string;
  entityType?: string | null;
  entityId?: string | null;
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
    status: "available" | "not_authorized";
    total: number;
    breakdown: DashboardStatusSlice[];
  };
  upcomingDeadlines: {
    status: "available" | "not_authorized";
    items: DashboardDeadlineItem[];
  };
  tasksDue: {
    status: "available" | "not_authorized";
    overdueCount: number;
    todayCount: number;
    items: DashboardTaskDueItem[];
  };
  recentActivity: {
    status: "available" | "not_authorized";
    activities: DashboardActivity[];
  };
}

const notAuthorizedMetric: DashboardMetric = {
  status: "not_authorized",
  value: null,
};

const ACTIVITY_DESCRIPTIONS: Record<
  string,
  { action: string; subject: string; tone: DashboardActivity["tone"] }
> = {
  "student.created": {
    action: "registered a student",
    subject: "Student",
    tone: "green",
  },
  "student.updated": {
    action: "updated a student profile",
    subject: "Student",
    tone: "blue",
  },
  "student.reassigned": {
    action: "reassigned a student",
    subject: "Student",
    tone: "blue",
  },
  "lead.created": {
    action: "logged a new enquiry",
    subject: "Enquiry",
    tone: "green",
  },
  "lead.updated": {
    action: "updated an enquiry",
    subject: "Enquiry",
    tone: "blue",
  },
  "lead.status_changed": {
    action: "updated an enquiry status",
    subject: "Enquiry",
    tone: "blue",
  },
  "lead.bulk_updated": {
    action: "bulk updated enquiries",
    subject: "Enquiry",
    tone: "blue",
  },
  "lead.follow_up_logged": {
    action: "recorded a follow-up",
    subject: "Enquiry",
    tone: "blue",
  },
  "lead.converted": {
    action: "converted an enquiry to a student",
    subject: "Conversion",
    tone: "green",
  },
  "application.created": {
    action: "created an application",
    subject: "Application",
    tone: "green",
  },
  "application.updated": {
    action: "updated an application",
    subject: "Application",
    tone: "blue",
  },
  "application.update_added": {
    action: "added an application update",
    subject: "Application",
    tone: "blue",
  },
  "document.uploaded": {
    action: "uploaded a document",
    subject: "Document",
    tone: "green",
  },
  "document.updated": {
    action: "reviewed a document",
    subject: "Document",
    tone: "blue",
  },
  "document.deleted": {
    action: "removed a document",
    subject: "Document",
    tone: "blue",
  },
  "task.created": {
    action: "created a task",
    subject: "Task",
    tone: "blue",
  },
  "task.reassigned": {
    action: "reassigned a task",
    subject: "Task",
    tone: "blue",
  },
  "task.completed": {
    action: "completed a task",
    subject: "Task",
    tone: "green",
  },
  "employee.created": {
    action: "added a team member",
    subject: "Team",
    tone: "green",
  },
  "employee.profile_updated": {
    action: "updated a team profile",
    subject: "Team",
    tone: "blue",
  },
  "employee.activated": {
    action: "activated a team member",
    subject: "Team",
    tone: "green",
  },
  "employee.deactivated": {
    action: "deactivated a team member",
    subject: "Team",
    tone: "blue",
  },
  "students.archived": {
    action: "moved a student to Trash",
    subject: "Trash",
    tone: "blue",
  },
  "students.restored": {
    action: "restored a student from Trash",
    subject: "Trash",
    tone: "green",
  },
  "students.permanently_deleted": {
    action: "permanently deleted a student",
    subject: "Trash",
    tone: "blue",
  },
  "leads.archived": {
    action: "moved an enquiry to Trash",
    subject: "Trash",
    tone: "blue",
  },
  "leads.restored": {
    action: "restored an enquiry from Trash",
    subject: "Trash",
    tone: "green",
  },
  "leads.permanently_deleted": {
    action: "permanently deleted an enquiry",
    subject: "Trash",
    tone: "blue",
  },
  "applications.archived": {
    action: "moved an application to Trash",
    subject: "Trash",
    tone: "blue",
  },
  "applications.restored": {
    action: "restored an application from Trash",
    subject: "Trash",
    tone: "green",
  },
  "applications.permanently_deleted": {
    action: "permanently deleted an application",
    subject: "Trash",
    tone: "blue",
  },
  "tasks.archived": {
    action: "moved a task to Trash",
    subject: "Trash",
    tone: "blue",
  },
  "tasks.restored": {
    action: "restored a task from Trash",
    subject: "Trash",
    tone: "green",
  },
  "tasks.permanently_deleted": {
    action: "permanently deleted a task",
    subject: "Trash",
    tone: "blue",
  },
  "documents.archived": {
    action: "moved a document to Trash",
    subject: "Trash",
    tone: "blue",
  },
  "documents.restored": {
    action: "restored a document from Trash",
    subject: "Trash",
    tone: "green",
  },
  "documents.permanently_deleted": {
    action: "permanently deleted a document",
    subject: "Trash",
    tone: "blue",
  },
  "trash.emptied": {
    action: "emptied Trash",
    subject: "Trash",
    tone: "blue",
  },
};

const CLOSED_APP_STATUSES = ["Rejected", "Withdrawn"];

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: AccessScopeService,
  ) {}

  async getSummary(user: AuthenticatedUser): Promise<DashboardSummary> {
    const isAdmin = this.scope.isAdministrator(user);

    const [
      studentMetric,
      enquiryMetric,
      applicationStats,
      deadlines,
      tasksDue,
      recentActivity,
    ] = await Promise.all([
      this.getStudentMetrics(user, isAdmin),
      this.getEnquiryMetric(user, isAdmin),
      this.getApplicationStats(user, isAdmin),
      this.getUpcomingDeadlines(user, isAdmin),
      this.getTasksDue(user, isAdmin),
      this.getRecentActivity(user, isAdmin),
    ]);

    return {
      metrics: {
        totalStudents: studentMetric.totalStudents,
        activeApplications: applicationStats.activeApplications,
        newEnquiries:
          enquiryMetric.status === "available"
            ? enquiryMetric
            : studentMetric.newEnquiries,
        visaApproved:
          applicationStats.visaApproved.status === "available"
            ? applicationStats.visaApproved
            : studentMetric.visaApproved,
      },
      applicationOverview: applicationStats.overview,
      upcomingDeadlines: deadlines,
      tasksDue,
      recentActivity,
    };
  }

  private async getStudentMetrics(
    user: AuthenticatedUser,
    isAdmin: boolean,
  ): Promise<{
    totalStudents: DashboardMetric;
    newEnquiries: DashboardMetric;
    visaApproved: DashboardMetric;
  }> {
    if (!isAdmin && !user.permissions.includes("students.view")) {
      return {
        totalStudents: notAuthorizedMetric,
        newEnquiries: notAuthorizedMetric,
        visaApproved: notAuthorizedMetric,
      };
    }

    const scopeLevel = this.scope.resolveScope(user, "students", "view");
    if (scopeLevel === "none") {
      return {
        totalStudents: notAuthorizedMetric,
        newEnquiries: notAuthorizedMetric,
        visaApproved: notAuthorizedMetric,
      };
    }

    const scopeWhere = (await this.scope.buildRecordWhere(
      user,
      "students",
      "view",
    )) as Prisma.StudentWhereInput;

    const counts = await this.prisma.student.groupBy({
      by: ["status"],
      where: {
        organizationId: user.organizationId,
        archivedAt: null,
        ...scopeWhere,
      },
      _count: { _all: true },
    });

    const total = counts.reduce((sum, item) => sum + item._count._all, 0);
    const byStatus = (status: StudentStatus) =>
      counts.find((item) => item.status === status)?._count._all ?? 0;

    return {
      totalStudents: { status: "available", value: total },
      newEnquiries: {
        status: "available",
        value: byStatus(StudentStatus.NEW_ENQUIRY),
      },
      visaApproved: {
        status: "available",
        value: byStatus(StudentStatus.VISA_APPROVED),
      },
    };
  }

  private async getEnquiryMetric(
    user: AuthenticatedUser,
    isAdmin: boolean,
  ): Promise<DashboardMetric> {
    if (!isAdmin && !user.permissions.includes("leads.view")) {
      return notAuthorizedMetric;
    }
    const scopeLevel = this.scope.resolveScope(user, "leads", "view");
    if (scopeLevel === "none") {
      return notAuthorizedMetric;
    }
    const scopeWhere = (await this.scope.buildRecordWhere(
      user,
      "leads",
      "view",
    )) as Prisma.LeadWhereInput;

    const count = await this.prisma.lead.count({
      where: {
        organizationId: user.organizationId,
        archivedAt: null,
        ...scopeWhere,
        convertedStudentId: null,
        status: "New",
      },
    });
    return { status: "available", value: count };
  }

  private async getApplicationStats(
    user: AuthenticatedUser,
    isAdmin: boolean,
  ): Promise<{
    activeApplications: DashboardMetric;
    visaApproved: DashboardMetric;
    overview: DashboardSummary["applicationOverview"];
  }> {
    if (!isAdmin && !user.permissions.includes("applications.view")) {
      return {
        activeApplications: notAuthorizedMetric,
        visaApproved: notAuthorizedMetric,
        overview: { status: "not_authorized", total: 0, breakdown: [] },
      };
    }

    const scopeLevel = this.scope.resolveScope(user, "applications", "view");
    if (scopeLevel === "none") {
      return {
        activeApplications: notAuthorizedMetric,
        visaApproved: notAuthorizedMetric,
        overview: { status: "not_authorized", total: 0, breakdown: [] },
      };
    }

    const scopeWhere = (await this.scope.buildRecordWhere(
      user,
      "applications",
      "view",
    )) as Prisma.ApplicationWhereInput;

    const baseWhere: Prisma.ApplicationWhereInput = {
      organizationId: user.organizationId,
      archivedAt: null,
      ...scopeWhere,
    };

    const [grouped, activeCount, visaApprovedCount] = await Promise.all([
      this.prisma.application.groupBy({
        by: ["status"],
        where: baseWhere,
        _count: { _all: true },
      }),
      this.prisma.application.count({
        where: { ...baseWhere, status: { notIn: CLOSED_APP_STATUSES } },
      }),
      this.prisma.application.count({
        where: { ...baseWhere, visaStatus: VisaStatus.APPROVED },
      }),
    ]);

    const breakdown = grouped
      .map((item) => ({ status: item.status, count: item._count._all }))
      .sort((a, b) => b.count - a.count);
    const total = breakdown.reduce((sum, item) => sum + item.count, 0);

    return {
      activeApplications: { status: "available", value: activeCount },
      visaApproved: { status: "available", value: visaApprovedCount },
      overview: { status: "available", total, breakdown },
    };
  }

  private async getUpcomingDeadlines(
    user: AuthenticatedUser,
    isAdmin: boolean,
  ): Promise<DashboardSummary["upcomingDeadlines"]> {
    if (!isAdmin && !user.permissions.includes("applications.view")) {
      return { status: "not_authorized", items: [] };
    }
    const scopeLevel = this.scope.resolveScope(user, "applications", "view");
    if (scopeLevel === "none") {
      return { status: "not_authorized", items: [] };
    }
    const appScope = (await this.scope.buildRecordWhere(
      user,
      "applications",
      "view",
    )) as Prisma.ApplicationWhereInput;

    const now = new Date();
    const startOfToday = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const thirtyDaysOut = new Date(startOfToday);
    thirtyDaysOut.setUTCDate(thirtyDaysOut.getUTCDate() + 30);

    const deadlines = await this.prisma.applicationDeadline.findMany({
      where: {
        organizationId: user.organizationId,
        dueDate: { gte: startOfToday, lte: thirtyDaysOut },
        application: {
          ...appScope,
          archivedAt: null,
          status: { in: ["Draft", "Documents Pending"] },
        },
      },
      orderBy: [{ dueDate: "asc" }],
      take: 8,
      select: {
        id: true,
        label: true,
        dueDate: true,
        application: {
          select: {
            id: true,
            reference: true,
            university: true,
            program: true,
            status: true,
            student: { select: { fullName: true } },
          },
        },
      },
    });

    return {
      status: "available",
      items: deadlines.map((d) => ({
        id: d.id,
        applicationId: d.application.id,
        applicationReference: d.application.reference,
        studentName: d.application.student.fullName,
        university: d.application.university,
        program: d.application.program,
        label: d.label,
        dueDate: d.dueDate.toISOString(),
        status: d.application.status,
      })),
    };
  }

  private async getTasksDue(
    user: AuthenticatedUser,
    isAdmin: boolean,
  ): Promise<DashboardSummary["tasksDue"]> {
    if (!isAdmin && !user.permissions.includes("tasks.view")) {
      return { status: "not_authorized", overdueCount: 0, todayCount: 0, items: [] };
    }
    const scopeLevel = this.scope.resolveScope(user, "tasks", "view");
    if (scopeLevel === "none") {
      return { status: "not_authorized", overdueCount: 0, todayCount: 0, items: [] };
    }
    const scopeWhere = (await this.scope.buildRecordWhere(
      user,
      "tasks",
      "view",
    )) as Prisma.TaskWhereInput;

    const now = new Date();
    const startOfToday = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const startOfTomorrow = new Date(startOfToday);
    startOfTomorrow.setUTCDate(startOfTomorrow.getUTCDate() + 1);

    const openWhere: Prisma.TaskWhereInput = {
      organizationId: user.organizationId,
      archivedAt: null,
      ...scopeWhere,
      status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS] },
    };

    const [overdueCount, todayCount, items] = await Promise.all([
      this.prisma.task.count({
        where: { ...openWhere, dueAt: { lt: startOfToday } },
      }),
      this.prisma.task.count({
        where: { ...openWhere, dueAt: { gte: startOfToday, lt: startOfTomorrow } },
      }),
      this.prisma.task.findMany({
        where: { ...openWhere, dueAt: { lt: startOfTomorrow } },
        orderBy: [{ dueAt: "asc" }],
        take: 6,
        select: {
          id: true,
          title: true,
          category: true,
          priority: true,
          status: true,
          dueAt: true,
          student: { select: { fullName: true } },
          lead: { select: { fullName: true } },
          application: { select: { reference: true } },
        },
      }),
    ]);

    return {
      status: "available",
      overdueCount,
      todayCount,
      items: items.map((task) => ({
        id: task.id,
        title: task.title,
        category: task.category,
        priority: String(task.priority),
        status: String(task.status),
        dueAt: task.dueAt.toISOString(),
        isOverdue: task.dueAt < startOfToday,
        linkedLabel:
          task.student?.fullName ??
          task.lead?.fullName ??
          task.application?.reference ??
          null,
      })),
    };
  }

  private async getRecentActivity(
    user: AuthenticatedUser,
    isAdmin: boolean,
  ): Promise<DashboardSummary["recentActivity"]> {
    const canAll = isAdmin || user.permissions.includes("activity.view.all");
    const canTeam = user.permissions.includes("activity.view.team");
    const canSelf = user.permissions.includes("activity.view.self");

    if (!canAll && !canTeam && !canSelf) {
      return { status: "not_authorized", activities: [] };
    }

    const where: Prisma.AuditLogWhereInput = {
      organizationId: user.organizationId,
      action: { in: Object.keys(ACTIVITY_DESCRIPTIONS) },
    };

    if (!canAll) {
      if (canTeam) {
        const teamIds = await this.scope.getTeamUserIds(user);
        where.actorUserId = { in: teamIds };
      } else {
        const [studentRows, leadRows, appRows, taskRows] = await Promise.all([
          this.prisma.student.findMany({
            where: {
              organizationId: user.organizationId,
              assignedEmployeeId: user.id,
              archivedAt: null,
            },
            select: { id: true },
            take: 100,
          }),
          this.prisma.lead.findMany({
            where: {
              organizationId: user.organizationId,
              assignedEmployeeId: user.id,
              archivedAt: null,
            },
            select: { id: true },
            take: 100,
          }),
          this.prisma.application.findMany({
            where: {
              organizationId: user.organizationId,
              assignedEmployeeId: user.id,
              archivedAt: null,
            },
            select: { id: true },
            take: 100,
          }),
          this.prisma.task.findMany({
            where: {
              organizationId: user.organizationId,
              assignedEmployeeId: user.id,
              archivedAt: null,
            },
            select: { id: true },
            take: 100,
          }),
        ]);
        const scopedOr: Prisma.AuditLogWhereInput[] = [{ actorUserId: user.id }];
        if (studentRows.length > 0) {
          scopedOr.push({ entityType: "Student", entityId: { in: studentRows.map((r) => r.id) } });
        }
        if (leadRows.length > 0) {
          scopedOr.push({ entityType: "Lead", entityId: { in: leadRows.map((r) => r.id) } });
        }
        if (appRows.length > 0) {
          scopedOr.push({ entityType: "Application", entityId: { in: appRows.map((r) => r.id) } });
        }
        if (taskRows.length > 0) {
          scopedOr.push({ entityType: "Task", entityId: { in: taskRows.map((r) => r.id) } });
        }
        where.OR = scopedOr;
      }
    }

    const records = await this.prisma.auditLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 8,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        metadata: true,
        createdAt: true,
        actor: { select: { firstName: true, lastName: true } },
      },
    });

    return {
      status: "available",
      activities: records.flatMap((record) => {
        const description = ACTIVITY_DESCRIPTIONS[record.action];
        if (!description) return [];
        const meta =
          record.metadata && typeof record.metadata === "object"
            ? (record.metadata as Record<string, unknown>)
            : null;
        const subjectDetail =
          (typeof meta?.studentReference === "string" && meta.studentReference) ||
          (typeof meta?.reference === "string" && meta.reference) ||
          (typeof meta?.leadReference === "string" && meta.leadReference) ||
          (typeof meta?.title === "string" && meta.title) ||
          (typeof meta?.fullName === "string" && meta.fullName) ||
          (typeof meta?.university === "string" && meta.university) ||
          (typeof meta?.originalName === "string" && meta.originalName) ||
          null;
        const transition =
          typeof meta?.previousStatus === "string" && typeof meta?.newStatus === "string"
            ? `${meta.previousStatus} → ${meta.newStatus}`
            : null;
        const actionText = transition
          ? record.action === "lead.converted"
            ? `${description.action} (${transition})`
            : `changed enquiry status (${transition})`
          : description.action;
        return [
          {
            id: record.id,
            person: record.actor
              ? `${record.actor.firstName} ${record.actor.lastName}`
              : "System",
            action: actionText,
            subject: subjectDetail
              ? `${description.subject} · ${subjectDetail}`
              : description.subject,
            entityType: record.entityType,
            entityId: record.entityId,
            occurredAt: record.createdAt.toISOString(),
            tone: description.tone,
          },
        ];
      }),
    };
  }
}
