import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "../generated/prisma/client";
import { AccessScopeService, ScopedModule } from "../auth/access-scope.service";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { PrismaService } from "../prisma/prisma.service";

export type ArchivableEntityType = "student" | "lead" | "application" | "task";

const ENTITY_TO_MODULE: Record<ArchivableEntityType, Exclude<ScopedModule, "employees">> = {
  student: "students",
  lead: "leads",
  application: "applications",
  task: "tasks",
};

const ENTITY_LABEL: Record<ArchivableEntityType, string> = {
  student: "Student",
  lead: "Lead",
  application: "Application",
  task: "Task",
};

export interface ArchivedRecordItem {
  entityType: ArchivableEntityType;
  id: string;
  title: string;
  subtitle: string;
  archivedAt: Date;
  archivedByUserId: string | null;
}

@Injectable()
export class ArchiveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: AccessScopeService,
  ) {}

  private normalizeEntityType(raw: string): ArchivableEntityType {
    const normalized = raw.trim().toLowerCase();
    if (
      normalized === "student" ||
      normalized === "lead" ||
      normalized === "application" ||
      normalized === "task"
    ) {
      return normalized;
    }
    throw new BadRequestException(
      "entityType must be one of: student, lead, application, task.",
    );
  }

  async listArchived(
    actor: AuthenticatedUser,
    options: { entityType?: string; page?: number; pageSize?: number } = {},
  ) {
    const page = Math.max(1, Math.floor(options.page ?? 1));
    const pageSize = Math.min(100, Math.max(1, Math.floor(options.pageSize ?? 25)));
    const requestedTypes: ArchivableEntityType[] = options.entityType
      ? [this.normalizeEntityType(options.entityType)]
      : ["student", "lead", "application", "task"];

    const results: ArchivedRecordItem[] = [];
    let accessibleCount = 0;

    for (const type of requestedTypes) {
      const moduleName = ENTITY_TO_MODULE[type];
      let scopeWhere: Record<string, unknown>;
      try {
        scopeWhere = await this.scope.buildRecordWhere(actor, moduleName, "view");
        accessibleCount += 1;
      } catch (err) {
        if (options.entityType) {
          throw err;
        }
        continue;
      }

      if (type === "student") {
        const rows = await this.prisma.student.findMany({
          where: {
            organizationId: actor.organizationId,
            archivedAt: { not: null },
            ...(scopeWhere as Prisma.StudentWhereInput),
          },
          select: {
            id: true,
            reference: true,
            fullName: true,
            intendedDestination: true,
            archivedAt: true,
            archivedByUserId: true,
          },
          orderBy: { archivedAt: "desc" },
          take: 100,
        });
        for (const row of rows) {
          if (!row.archivedAt) continue;
          results.push({
            entityType: "student",
            id: row.id,
            title: row.fullName,
            subtitle: `${row.reference} · ${row.intendedDestination}`,
            archivedAt: row.archivedAt,
            archivedByUserId: row.archivedByUserId,
          });
        }
      } else if (type === "lead") {
        const rows = await this.prisma.lead.findMany({
          where: {
            organizationId: actor.organizationId,
            archivedAt: { not: null },
            ...(scopeWhere as Prisma.LeadWhereInput),
          },
          select: {
            id: true,
            reference: true,
            fullName: true,
            status: true,
            archivedAt: true,
            archivedByUserId: true,
          },
          orderBy: { archivedAt: "desc" },
          take: 100,
        });
        for (const row of rows) {
          if (!row.archivedAt) continue;
          results.push({
            entityType: "lead",
            id: row.id,
            title: row.fullName,
            subtitle: `${row.reference} · ${row.status}`,
            archivedAt: row.archivedAt,
            archivedByUserId: row.archivedByUserId,
          });
        }
      } else if (type === "application") {
        const rows = await this.prisma.application.findMany({
          where: {
            organizationId: actor.organizationId,
            archivedAt: { not: null },
            ...(scopeWhere as Prisma.ApplicationWhereInput),
          },
          select: {
            id: true,
            reference: true,
            university: true,
            program: true,
            archivedAt: true,
            archivedByUserId: true,
          },
          orderBy: { archivedAt: "desc" },
          take: 100,
        });
        for (const row of rows) {
          if (!row.archivedAt) continue;
          results.push({
            entityType: "application",
            id: row.id,
            title: row.university,
            subtitle: `${row.reference} · ${row.program}`,
            archivedAt: row.archivedAt,
            archivedByUserId: row.archivedByUserId,
          });
        }
      } else {
        const rows = await this.prisma.task.findMany({
          where: {
            organizationId: actor.organizationId,
            archivedAt: { not: null },
            ...(scopeWhere as Prisma.TaskWhereInput),
          },
          select: {
            id: true,
            title: true,
            category: true,
            status: true,
            archivedAt: true,
            archivedByUserId: true,
          },
          orderBy: { archivedAt: "desc" },
          take: 100,
        });
        for (const row of rows) {
          if (!row.archivedAt) continue;
          results.push({
            entityType: "task",
            id: row.id,
            title: row.title,
            subtitle: `${row.category} · ${row.status}`,
            archivedAt: row.archivedAt,
            archivedByUserId: row.archivedByUserId,
          });
        }
      }
    }

    if (accessibleCount === 0) {
      throw new ForbiddenException("You do not have permission to view archived records.");
    }

    results.sort((a, b) => b.archivedAt.getTime() - a.archivedAt.getTime());
    const total = results.length;
    const start = (page - 1) * pageSize;
    return {
      data: results.slice(start, start + pageSize),
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }

  async archiveRecord(actor: AuthenticatedUser, rawEntityType: string, id: string) {
    const entityType = this.normalizeEntityType(rawEntityType);
    const moduleName = ENTITY_TO_MODULE[entityType];
    const scopeWhere = await this.scope.buildRecordWhere(actor, moduleName, "update");
    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      const updated = await this.updateArchiveState(
        tx,
        entityType,
        actor.organizationId,
        id,
        scopeWhere,
        now,
        actor.id,
      );

      await tx.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: `${moduleName}.archived`,
          entityType: ENTITY_LABEL[entityType],
          entityId: id,
          metadata: { archivedAt: now.toISOString() } satisfies Prisma.InputJsonObject,
        },
      });

      return updated;
    });
  }

  async restoreRecord(actor: AuthenticatedUser, rawEntityType: string, id: string) {
    const entityType = this.normalizeEntityType(rawEntityType);
    const moduleName = ENTITY_TO_MODULE[entityType];
    const scopeWhere = await this.scope.buildRecordWhere(actor, moduleName, "update");

    return this.prisma.$transaction(async (tx) => {
      const updated = await this.updateArchiveState(
        tx,
        entityType,
        actor.organizationId,
        id,
        scopeWhere,
        null,
        null,
      );

      await tx.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: `${moduleName}.restored`,
          entityType: ENTITY_LABEL[entityType],
          entityId: id,
          metadata: { restored: true } satisfies Prisma.InputJsonObject,
        },
      });

      return updated;
    });
  }

  private async updateArchiveState(
    tx: Prisma.TransactionClient,
    entityType: ArchivableEntityType,
    organizationId: string,
    id: string,
    scopeWhere: Record<string, unknown>,
    archivedAt: Date | null,
    archivedByUserId: string | null,
  ) {
    const whereBase = { id, organizationId, ...scopeWhere };
    const data = { archivedAt, archivedByUserId };

    if (entityType === "student") {
      const existing = await tx.student.findFirst({
        where: whereBase as Prisma.StudentWhereInput,
        select: { id: true },
      });
      if (!existing) throw new NotFoundException("Student not found");
      const updated = await tx.student.update({
        where: { id: existing.id },
        data,
        select: { id: true, fullName: true, archivedAt: true, archivedByUserId: true },
      });
      return { entityType, ...updated };
    }

    if (entityType === "lead") {
      const existing = await tx.lead.findFirst({
        where: whereBase as Prisma.LeadWhereInput,
        select: { id: true },
      });
      if (!existing) throw new NotFoundException("Lead not found");
      const updated = await tx.lead.update({
        where: { id: existing.id },
        data,
        select: { id: true, fullName: true, archivedAt: true, archivedByUserId: true },
      });
      return { entityType, ...updated };
    }

    if (entityType === "application") {
      const existing = await tx.application.findFirst({
        where: whereBase as Prisma.ApplicationWhereInput,
        select: { id: true },
      });
      if (!existing) throw new NotFoundException("Application not found");
      const updated = await tx.application.update({
        where: { id: existing.id },
        data,
        select: { id: true, university: true, archivedAt: true, archivedByUserId: true },
      });
      return { entityType, ...updated };
    }

    const existing = await tx.task.findFirst({
      where: whereBase as Prisma.TaskWhereInput,
      select: { id: true },
    });
    if (!existing) throw new NotFoundException("Task not found");
    const updated = await tx.task.update({
      where: { id: existing.id },
      data,
      select: { id: true, title: true, archivedAt: true, archivedByUserId: true },
    });
    return { entityType, ...updated };
  }
}
