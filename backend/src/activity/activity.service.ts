import { ForbiddenException, Injectable } from "@nestjs/common";
import { Prisma } from "../generated/prisma/client";
import { AccessScopeService } from "../auth/access-scope.service";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { PrismaService } from "../prisma/prisma.service";

export interface ActivityQuery {
  entityType?: string;
  entityId?: string;
  action?: string;
  page?: number;
  pageSize?: number;
}

@Injectable()
export class ActivityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: AccessScopeService,
  ) {}

  async list(actor: AuthenticatedUser, query: ActivityQuery) {
    const isAdmin = this.scope.isAdministrator(actor);
    const canAll = isAdmin || actor.permissions.includes("activity.view.all");
    const canTeam = actor.permissions.includes("activity.view.team");
    const canSelf = actor.permissions.includes("activity.view.self");

    if (!canAll && !canTeam && !canSelf) {
      throw new ForbiddenException("You do not have permission to view activity logs.");
    }

    const conditions: Prisma.AuditLogWhereInput[] = [
      { organizationId: actor.organizationId },
    ];
    if (query.entityType) conditions.push({ entityType: query.entityType });
    if (query.entityId) conditions.push({ entityId: query.entityId });
    if (query.action) conditions.push({ action: query.action });

    if (!canAll) {
      const orClauses: Prisma.AuditLogWhereInput[] = [];
      if (canTeam) {
        const teamIds = await this.scope.getTeamUserIds(actor);
        orClauses.push({ actorUserId: { in: teamIds } });
      } else {
        orClauses.push({ actorUserId: actor.id });
      }

      const studentScope =
        this.scope.resolveScope(actor, "students", "view") !== "none"
          ? ((await this.scope.buildRecordWhere(
              actor,
              "students",
              "view",
            )) as Prisma.StudentWhereInput)
          : null;
      const leadScope =
        this.scope.resolveScope(actor, "leads", "view") !== "none"
          ? ((await this.scope.buildRecordWhere(
              actor,
              "leads",
              "view",
            )) as Prisma.LeadWhereInput)
          : null;
      const appScope =
        this.scope.resolveScope(actor, "applications", "view") !== "none"
          ? ((await this.scope.buildRecordWhere(
              actor,
              "applications",
              "view",
            )) as Prisma.ApplicationWhereInput)
          : null;
      const taskScope =
        this.scope.resolveScope(actor, "tasks", "view") !== "none"
          ? ((await this.scope.buildRecordWhere(
              actor,
              "tasks",
              "view",
            )) as Prisma.TaskWhereInput)
          : null;

      const [studentIds, leadIds, appIds, taskIds, docIds] = await Promise.all([
        studentScope
          ? this.prisma.student.findMany({
              where: { AND: [{ organizationId: actor.organizationId }, studentScope] },
              select: { id: true },
              take: 500,
            })
          : Promise.resolve([]),
        leadScope
          ? this.prisma.lead.findMany({
              where: { AND: [{ organizationId: actor.organizationId }, leadScope] },
              select: { id: true },
              take: 500,
            })
          : Promise.resolve([]),
        appScope
          ? this.prisma.application.findMany({
              where: { AND: [{ organizationId: actor.organizationId }, appScope] },
              select: { id: true },
              take: 500,
            })
          : Promise.resolve([]),
        taskScope
          ? this.prisma.task.findMany({
              where: { AND: [{ organizationId: actor.organizationId }, taskScope] },
              select: { id: true },
              take: 500,
            })
          : Promise.resolve([]),
        studentScope && actor.permissions.includes("documents.view")
          ? this.prisma.document.findMany({
              where: {
                organizationId: actor.organizationId,
                student: studentScope,
              },
              select: { id: true },
              take: 500,
            })
          : Promise.resolve([]),
      ]);

      if (studentIds.length > 0) {
        orClauses.push({
          entityType: "Student",
          entityId: { in: studentIds.map((r) => r.id) },
        });
      }
      if (leadIds.length > 0) {
        orClauses.push({
          entityType: "Lead",
          entityId: { in: leadIds.map((r) => r.id) },
        });
      }
      if (appIds.length > 0) {
        orClauses.push({
          entityType: "Application",
          entityId: { in: appIds.map((r) => r.id) },
        });
      }
      if (taskIds.length > 0) {
        orClauses.push({
          entityType: "Task",
          entityId: { in: taskIds.map((r) => r.id) },
        });
      }
      if (docIds.length > 0) {
        orClauses.push({
          entityType: "Document",
          entityId: { in: docIds.map((r) => r.id) },
        });
      }

      conditions.push({ OR: orClauses });
    }

    const where: Prisma.AuditLogWhereInput = { AND: conditions };

    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 30));

    const [total, data] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          action: true,
          entityType: true,
          entityId: true,
          metadata: true,
          createdAt: true,
          actor: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
        },
      }),
    ]);

    return {
      data,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
      },
    };
  }
}
