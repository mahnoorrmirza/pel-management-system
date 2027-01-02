import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Prisma } from "../generated/prisma/client";
import { AccessScopeService } from "../auth/access-scope.service";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import {
  DOCUMENT_ARCHIVE_MIGRATION_NOTICE,
  isMissingDocumentArchiveColumnError,
} from "../common/prisma-schema-compat";
import { PrismaService } from "../prisma/prisma.service";
import { DocumentStorageService } from "../storage/document-storage.service";

export type ArchivableEntityType =
  | "student"
  | "lead"
  | "application"
  | "task"
  | "document";

const ALL_ENTITY_TYPES: readonly ArchivableEntityType[] = [
  "student",
  "lead",
  "application",
  "task",
  "document",
];

// Bottom-up deletion order so child records are removed before parents without cascading.
const EMPTY_TRASH_ORDER: readonly ArchivableEntityType[] = [
  "document",
  "task",
  "application",
  "lead",
  "student",
];

const ENTITY_LABEL: Record<ArchivableEntityType, string> = {
  student: "Student",
  lead: "Lead",
  application: "Application",
  task: "Task",
  document: "Document",
};

const AUDIT_MODULE: Record<ArchivableEntityType, string> = {
  student: "students",
  lead: "leads",
  application: "applications",
  task: "tasks",
  document: "documents",
};

export interface ArchivedRecordItem {
  entityType: ArchivableEntityType;
  id: string;
  reference: string | null;
  title: string;
  subtitle: string;
  archivedAt: Date;
  archivedByUserId: string | null;
  archivedByName: string | null;
  parentArchived?: boolean;
  linkedRecordArchived?: boolean;
  linkedEntityType?: "student" | "lead";
  linkedEntityReference?: string;
}

export interface PermanentDeleteResult {
  deleted: true;
  entityType: ArchivableEntityType;
  id: string;
  fileCleanupWarning?: true;
}

export interface EmptyTrashResult {
  deletedCount: number;
  skippedCount: number;
  deletedByType: Record<ArchivableEntityType, number>;
  skippedByType: Record<ArchivableEntityType, number>;
  fileCleanupWarnings: number;
}

function emptyCounts(): Record<ArchivableEntityType, number> {
  return {
    student: 0,
    lead: 0,
    application: 0,
    task: 0,
    document: 0,
  };
}

@Injectable()
export class ArchiveService {
  private readonly logger = new Logger(ArchiveService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: AccessScopeService,
    private readonly storage: DocumentStorageService,
  ) {}

  private normalizeEntityType(raw: string): ArchivableEntityType {
    const normalized = raw.trim().toLowerCase();
    if (
      normalized === "student" ||
      normalized === "lead" ||
      normalized === "application" ||
      normalized === "task" ||
      normalized === "document"
    ) {
      return normalized;
    }
    throw new BadRequestException(
      "entityType must be one of: student, lead, application, task, document.",
    );
  }

  private isAdministrator(actor: AuthenticatedUser): boolean {
    return this.scope.isAdministrator(actor);
  }

  private async resolveDocumentScope(
    actor: AuthenticatedUser,
    operation: "view" | "delete" | "restore",
  ): Promise<Prisma.StudentWhereInput> {
    if (operation === "view") {
      if (
        !this.isAdministrator(actor) &&
        !actor.permissions.includes("documents.view")
      ) {
        throw new ForbiddenException("You do not have permission to view documents.");
      }
      return (await this.scope.buildRecordWhere(
        actor,
        "students",
        "view",
      )) as Prisma.StudentWhereInput;
    }

    if (
      !this.isAdministrator(actor) &&
      !actor.permissions.includes("documents.delete")
    ) {
      throw new ForbiddenException(
        operation === "delete"
          ? "You do not have permission to delete documents."
          : "You do not have permission to restore documents.",
      );
    }
    return (await this.scope.buildRecordWhere(
      actor,
      "students",
      "update",
    )) as Prisma.StudentWhereInput;
  }

  private async resolveUserNames(
    organizationId: string,
    userIds: Array<string | null>,
  ): Promise<Map<string, string>> {
    const uniqueIds = Array.from(
      new Set(userIds.filter((value): value is string => Boolean(value))),
    );
    if (uniqueIds.length === 0) return new Map();

    const users = await this.prisma.user.findMany({
      where: {
        organizationId,
        id: { in: uniqueIds },
      },
      select: { id: true, firstName: true, lastName: true, email: true },
    });

    const map = new Map<string, string>();
    for (const user of users) {
      const fullName = `${user.firstName} ${user.lastName}`.trim();
      map.set(user.id, fullName || user.email);
    }
    return map;
  }

  async listArchived(
    actor: AuthenticatedUser,
    options: {
      entityType?: string;
      search?: string;
      page?: number;
      pageSize?: number;
    } = {},
  ) {
    const page = Math.max(1, Math.floor(options.page ?? 1));
    const pageSize = Math.min(100, Math.max(1, Math.floor(options.pageSize ?? 25)));
    const search = options.search?.trim() || "";
    const fetchLimit = Math.min(500, page * pageSize);

    const requestedTypes: ArchivableEntityType[] = options.entityType
      ? [this.normalizeEntityType(options.entityType)]
      : [...ALL_ENTITY_TYPES];

    const results: ArchivedRecordItem[] = [];
    let accessibleCount = 0;
    let totalCount = 0;
    let documentMigrationPending = false;

    for (const type of requestedTypes) {
      if (type === "student") {
        let scopeWhere: Record<string, unknown>;
        try {
          scopeWhere = await this.scope.buildRecordWhere(actor, "students", "view");
          accessibleCount += 1;
        } catch (err) {
          if (options.entityType) throw err;
          continue;
        }

        const where: Prisma.StudentWhereInput = {
          organizationId: actor.organizationId,
          archivedAt: { not: null },
          AND: [
            scopeWhere as Prisma.StudentWhereInput,
            ...(search
              ? [
                  {
                    OR: [
                      { fullName: { contains: search } },
                      { reference: { contains: search } },
                      { email: { contains: search } },
                    ],
                  },
                ]
              : []),
          ],
        };

        const [count, rows] = await Promise.all([
          this.prisma.student.count({ where }),
          this.prisma.student.findMany({
            where,
            select: {
              id: true,
              reference: true,
              fullName: true,
              intendedDestination: true,
              archivedAt: true,
              archivedByUserId: true,
              convertedFrom: { select: { reference: true, archivedAt: true } },
            },
            orderBy: { archivedAt: "desc" },
            take: fetchLimit,
          }),
        ]);
        totalCount += count;

        for (const row of rows) {
          if (!row.archivedAt) continue;
          results.push({
            entityType: "student",
            id: row.id,
            reference: row.reference,
            title: row.fullName,
            subtitle: `${row.reference} · ${row.intendedDestination}`,
            archivedAt: row.archivedAt,
            archivedByUserId: row.archivedByUserId,
            archivedByName: null,
            ...(row.convertedFrom?.archivedAt
              ? {
                  linkedRecordArchived: true,
                  linkedEntityType: "lead" as const,
                  linkedEntityReference: row.convertedFrom.reference,
                }
              : {}),
          });
        }
      } else if (type === "lead") {
        let scopeWhere: Record<string, unknown>;
        try {
          scopeWhere = await this.scope.buildRecordWhere(actor, "leads", "view");
          accessibleCount += 1;
        } catch (err) {
          if (options.entityType) throw err;
          continue;
        }

        const where: Prisma.LeadWhereInput = {
          organizationId: actor.organizationId,
          archivedAt: { not: null },
          AND: [
            scopeWhere as Prisma.LeadWhereInput,
            ...(search
              ? [
                  {
                    OR: [
                      { fullName: { contains: search } },
                      { reference: { contains: search } },
                      { email: { contains: search } },
                    ],
                  },
                ]
              : []),
          ],
        };

        const [count, rows] = await Promise.all([
          this.prisma.lead.count({ where }),
          this.prisma.lead.findMany({
            where,
            select: {
              id: true,
              reference: true,
              fullName: true,
              status: true,
              archivedAt: true,
              archivedByUserId: true,
              convertedStudent: { select: { reference: true, archivedAt: true } },
            },
            orderBy: { archivedAt: "desc" },
            take: fetchLimit,
          }),
        ]);
        totalCount += count;

        for (const row of rows) {
          if (!row.archivedAt) continue;
          results.push({
            entityType: "lead",
            id: row.id,
            reference: row.reference,
            title: row.fullName,
            subtitle: `${row.reference} · ${row.status}`,
            archivedAt: row.archivedAt,
            archivedByUserId: row.archivedByUserId,
            archivedByName: null,
            ...(row.convertedStudent?.archivedAt
              ? {
                  linkedRecordArchived: true,
                  linkedEntityType: "student" as const,
                  linkedEntityReference: row.convertedStudent.reference,
                }
              : {}),
          });
        }
      } else if (type === "application") {
        let scopeWhere: Record<string, unknown>;
        try {
          scopeWhere = await this.scope.buildRecordWhere(actor, "applications", "view");
          accessibleCount += 1;
        } catch (err) {
          if (options.entityType) throw err;
          continue;
        }

        const where: Prisma.ApplicationWhereInput = {
          organizationId: actor.organizationId,
          archivedAt: { not: null },
          AND: [
            scopeWhere as Prisma.ApplicationWhereInput,
            ...(search
              ? [
                  {
                    OR: [
                      { reference: { contains: search } },
                      { university: { contains: search } },
                      { program: { contains: search } },
                      { student: { fullName: { contains: search } } },
                    ],
                  },
                ]
              : []),
          ],
        };

        const [count, rows] = await Promise.all([
          this.prisma.application.count({ where }),
          this.prisma.application.findMany({
            where,
            select: {
              id: true,
              reference: true,
              university: true,
              program: true,
              archivedAt: true,
              archivedByUserId: true,
              student: { select: { fullName: true, archivedAt: true } },
            },
            orderBy: { archivedAt: "desc" },
            take: fetchLimit,
          }),
        ]);
        totalCount += count;

        for (const row of rows) {
          if (!row.archivedAt) continue;
          results.push({
            entityType: "application",
            id: row.id,
            reference: row.reference,
            title: row.university,
            subtitle: `${row.reference} · ${row.program}${
              row.student?.fullName ? ` · ${row.student.fullName}` : ""
            }`,
            archivedAt: row.archivedAt,
            archivedByUserId: row.archivedByUserId,
            archivedByName: null,
            parentArchived: Boolean(row.student?.archivedAt),
          });
        }
      } else if (type === "task") {
        let scopeWhere: Record<string, unknown>;
        try {
          scopeWhere = await this.scope.buildRecordWhere(actor, "tasks", "view");
          accessibleCount += 1;
        } catch (err) {
          if (options.entityType) throw err;
          continue;
        }

        const where: Prisma.TaskWhereInput = {
          organizationId: actor.organizationId,
          archivedAt: { not: null },
          AND: [
            scopeWhere as Prisma.TaskWhereInput,
            ...(search
              ? [
                  {
                    OR: [
                      { title: { contains: search } },
                      { category: { contains: search } },
                    ],
                  },
                ]
              : []),
          ],
        };

        const [count, rows] = await Promise.all([
          this.prisma.task.count({ where }),
          this.prisma.task.findMany({
            where,
            select: {
              id: true,
              title: true,
              category: true,
              status: true,
              archivedAt: true,
              archivedByUserId: true,
              student: { select: { fullName: true, archivedAt: true } },
              application: { select: { reference: true, archivedAt: true } },
            },
            orderBy: { archivedAt: "desc" },
            take: fetchLimit,
          }),
        ]);
        totalCount += count;

        for (const row of rows) {
          if (!row.archivedAt) continue;
          const contextParts = [row.category, row.status];
          if (row.student?.fullName) contextParts.push(row.student.fullName);
          if (row.application?.reference) contextParts.push(row.application.reference);
          results.push({
            entityType: "task",
            id: row.id,
            reference: row.category,
            title: row.title,
            subtitle: contextParts.join(" · "),
            archivedAt: row.archivedAt,
            archivedByUserId: row.archivedByUserId,
            archivedByName: null,
            parentArchived: Boolean(row.student?.archivedAt || row.application?.archivedAt),
          });
        }
      } else {
        let studentScope: Prisma.StudentWhereInput;
        try {
          studentScope = await this.resolveDocumentScope(actor, "view");
          accessibleCount += 1;
        } catch (err) {
          if (options.entityType) throw err;
          continue;
        }

        const where: Prisma.DocumentWhereInput = {
          organizationId: actor.organizationId,
          archivedAt: { not: null },
          AND: [
            { student: studentScope },
            ...(search
              ? [
                  {
                    OR: [
                      { originalName: { contains: search } },
                      { category: { contains: search } },
                      { student: { fullName: { contains: search } } },
                    ],
                  },
                ]
              : []),
          ],
        };

        try {
          const [count, rows] = await Promise.all([
            this.prisma.document.count({ where }),
            this.prisma.document.findMany({
              where,
              select: {
                id: true,
                originalName: true,
                category: true,
                archivedAt: true,
                archivedByUserId: true,
                student: { select: { fullName: true, reference: true, archivedAt: true } },
              },
              orderBy: { archivedAt: "desc" },
              take: fetchLimit,
            }),
          ]);
          totalCount += count;

          for (const row of rows) {
            if (!row.archivedAt) continue;
            results.push({
              entityType: "document",
              id: row.id,
              reference: row.category,
              title: row.originalName,
              subtitle: `${row.category} · ${row.student.fullName} (${row.student.reference})`,
              archivedAt: row.archivedAt,
              archivedByUserId: row.archivedByUserId,
              archivedByName: null,
              parentArchived: Boolean(row.student.archivedAt),
            });
          }
        } catch (error) {
          if (!isMissingDocumentArchiveColumnError(error)) {
            throw error;
          }
          documentMigrationPending = true;
        }
      }
    }

    if (accessibleCount === 0) {
      throw new ForbiddenException("You do not have permission to view Trash.");
    }

    results.sort((a, b) => b.archivedAt.getTime() - a.archivedAt.getTime());
    const start = (page - 1) * pageSize;
    const paged = results.slice(start, start + pageSize);

    const userNames = await this.resolveUserNames(
      actor.organizationId,
      paged.map((item) => item.archivedByUserId),
    );
    const enriched = paged.map((item) => ({
      ...item,
      archivedByName: item.archivedByUserId
        ? userNames.get(item.archivedByUserId) ?? "Former user"
        : "System",
    }));

    return {
      data: enriched,
      meta: {
        page,
        pageSize,
        total: totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
      },
      ...(documentMigrationPending
        ? {
            documentMigrationPending: true,
            notice: DOCUMENT_ARCHIVE_MIGRATION_NOTICE,
          }
        : {}),
    };
  }

  async archiveRecord(actor: AuthenticatedUser, rawEntityType: string, id: string) {
    const entityType = this.normalizeEntityType(rawEntityType);
    const moduleName = AUDIT_MODULE[entityType];
    const scopeWhere =
      entityType === "document"
        ? await this.resolveDocumentScope(actor, "delete")
        : await this.scope.buildRecordWhere(actor, entityType === "student" ? "students" : entityType === "lead" ? "leads" : entityType === "application" ? "applications" : "tasks", "update");
    const now = new Date();

    try {
      return await this.prisma.$transaction(async (tx) => {
        const updated = await this.updateArchiveState(
          tx,
          entityType,
          actor.organizationId,
          id,
          scopeWhere,
          now,
          actor.id,
          "archive",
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
    } catch (error) {
      if (entityType === "document" && isMissingDocumentArchiveColumnError(error)) {
        throw new ServiceUnavailableException(DOCUMENT_ARCHIVE_MIGRATION_NOTICE);
      }
      throw error;
    }
  }

  async restoreRecord(actor: AuthenticatedUser, rawEntityType: string, id: string) {
    const entityType = this.normalizeEntityType(rawEntityType);
    const moduleName = AUDIT_MODULE[entityType];
    const scopeWhere =
      entityType === "document"
        ? await this.resolveDocumentScope(actor, "restore")
        : await this.scope.buildRecordWhere(actor, entityType === "student" ? "students" : entityType === "lead" ? "leads" : entityType === "application" ? "applications" : "tasks", "update");

    try {
      return await this.prisma.$transaction(async (tx) => {
        const updated = await this.updateArchiveState(
          tx,
          entityType,
          actor.organizationId,
          id,
          scopeWhere,
          null,
          null,
          "restore",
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
    } catch (error) {
      if (entityType === "document" && isMissingDocumentArchiveColumnError(error)) {
        throw new ServiceUnavailableException(DOCUMENT_ARCHIVE_MIGRATION_NOTICE);
      }
      throw error;
    }
  }

  async permanentlyDeleteRecord(
    actor: AuthenticatedUser,
    rawEntityType: string,
    id: string,
  ): Promise<PermanentDeleteResult> {
    if (!this.isAdministrator(actor)) {
      throw new ForbiddenException(
        "Only administrators can permanently delete records from Trash.",
      );
    }

    const entityType = this.normalizeEntityType(rawEntityType);
    let outcome;
    try {
      outcome = await this.deleteTrashedEntity(
        actor.organizationId,
        actor.id,
        entityType,
        id,
        false,
      );
    } catch (error) {
      if (entityType === "document" && isMissingDocumentArchiveColumnError(error)) {
        throw new ServiceUnavailableException(DOCUMENT_ARCHIVE_MIGRATION_NOTICE);
      }
      throw error;
    }

    if (outcome.status === "not_found") {
      throw new NotFoundException(
        `${ENTITY_LABEL[entityType]} not found in Trash.`,
      );
    }
    if (outcome.status === "blocked") {
      throw new ConflictException(outcome.reason);
    }

    let fileCleanupWarning = false;
    if (outcome.storageKey) {
      try {
        await this.storage.delete(outcome.storageKey);
      } catch (error) {
        fileCleanupWarning = true;
        this.logger.error(
          `Failed to delete stored file for document ${id} (${outcome.storageKey}): ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    return {
      deleted: true,
      entityType,
      id,
      ...(fileCleanupWarning ? { fileCleanupWarning: true } : {}),
    };
  }

  async emptyTrash(
    actor: AuthenticatedUser,
    options: { entityType?: string; confirm?: string },
  ): Promise<EmptyTrashResult> {
    if (!this.isAdministrator(actor)) {
      throw new ForbiddenException("Only administrators can empty Trash.");
    }
    if (options.confirm !== "EMPTY_TRASH") {
      throw new BadRequestException(
        'Confirmation must be exactly "EMPTY_TRASH".',
      );
    }

    const types = options.entityType
      ? [this.normalizeEntityType(options.entityType)]
      : [...EMPTY_TRASH_ORDER];

    const deletedByType = emptyCounts();
    const skippedByType = emptyCounts();
    const storageKeysToDelete: string[] = [];

    for (const entityType of types) {
      const ids = await this.listTrashedIds(actor.organizationId, entityType);
      for (const id of ids) {
        const outcome = await this.deleteTrashedEntity(
          actor.organizationId,
          actor.id,
          entityType,
          id,
          true,
        );
        if (outcome.status === "deleted") {
          deletedByType[entityType] += 1;
          if (outcome.storageKey) {
            storageKeysToDelete.push(outcome.storageKey);
          }
        } else if (outcome.status === "blocked") {
          skippedByType[entityType] += 1;
        }
      }
    }

    let fileCleanupWarnings = 0;
    for (const storageKey of storageKeysToDelete) {
      try {
        await this.storage.delete(storageKey);
      } catch (error) {
        fileCleanupWarnings += 1;
        this.logger.error(
          `Failed to delete stored file during Empty Trash (${storageKey}): ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    const deletedCount = Object.values(deletedByType).reduce((a, b) => a + b, 0);
    const skippedCount = Object.values(skippedByType).reduce((a, b) => a + b, 0);

    await this.prisma.auditLog.create({
      data: {
        organizationId: actor.organizationId,
        actorUserId: actor.id,
        action: "trash.emptied",
        entityType: "Trash",
        entityId: null,
        metadata: {
          entityTypeFilter: options.entityType ?? "all",
          deletedCount,
          skippedCount,
          deletedByType,
          skippedByType,
          fileCleanupWarnings,
        } satisfies Prisma.InputJsonObject,
      },
    });

    return {
      deletedCount,
      skippedCount,
      deletedByType,
      skippedByType,
      fileCleanupWarnings,
    };
  }

  private async listTrashedIds(
    organizationId: string,
    entityType: ArchivableEntityType,
  ): Promise<string[]> {
    const where = { organizationId, archivedAt: { not: null } };
    if (entityType === "student") {
      return (await this.prisma.student.findMany({ where, select: { id: true } })).map((r) => r.id);
    }
    if (entityType === "lead") {
      return (await this.prisma.lead.findMany({ where, select: { id: true } })).map((r) => r.id);
    }
    if (entityType === "application") {
      return (await this.prisma.application.findMany({ where, select: { id: true } })).map((r) => r.id);
    }
    if (entityType === "task") {
      return (await this.prisma.task.findMany({ where, select: { id: true } })).map((r) => r.id);
    }
    try {
      return (await this.prisma.document.findMany({ where, select: { id: true } })).map((r) => r.id);
    } catch (error) {
      if (isMissingDocumentArchiveColumnError(error)) {
        return [];
      }
      throw error;
    }
  }

  private async deleteTrashedEntity(
    organizationId: string,
    actorUserId: string,
    entityType: ArchivableEntityType,
    id: string,
    fromEmptyTrash: boolean,
  ): Promise<
    | { status: "deleted"; storageKey?: string }
    | { status: "not_found" }
    | { status: "blocked"; reason: string }
  > {
    return this.prisma.$transaction(async (tx) => {
      const moduleName = AUDIT_MODULE[entityType];
      const entityLabel = ENTITY_LABEL[entityType];
      let storageKey: string | undefined;
      let metadata: Record<string, string | number | boolean> = {
        fromEmptyTrash,
      };

      if (entityType === "student") {
        const existing = await tx.student.findFirst({
          where: { id, organizationId, archivedAt: { not: null } },
          select: { id: true, reference: true, fullName: true },
        });
        if (!existing) return { status: "not_found" };

        const [
          activeApps,
          trashedApps,
          activeTasks,
          trashedTasks,
          activeLeads,
        ] = await Promise.all([
          tx.application.count({ where: { organizationId, studentId: id, archivedAt: null } }),
          tx.application.count({ where: { organizationId, studentId: id, archivedAt: { not: null } } }),
          tx.task.count({ where: { organizationId, studentId: id, archivedAt: null } }),
          tx.task.count({ where: { organizationId, studentId: id, archivedAt: { not: null } } }),
          tx.lead.count({ where: { organizationId, convertedStudentId: id, archivedAt: null } }),
        ]);

        let activeDocs = 0;
        let trashedDocs = 0;
        let unknownDocs = 0;
        try {
          [activeDocs, trashedDocs] = await Promise.all([
            tx.document.count({ where: { organizationId, studentId: id, archivedAt: null } }),
            tx.document.count({ where: { organizationId, studentId: id, archivedAt: { not: null } } }),
          ]);
        } catch (error) {
          if (!isMissingDocumentArchiveColumnError(error)) {
            throw error;
          }
          unknownDocs = await tx.document.count({
            where: { organizationId, studentId: id },
          });
        }

        const activeBlockers: string[] = [];
        const trashedBlockers: string[] = [];
        if (activeApps > 0) activeBlockers.push(`${activeApps} active application(s)`);
        if (activeDocs > 0) activeBlockers.push(`${activeDocs} active document(s)`);
        if (activeTasks > 0) activeBlockers.push(`${activeTasks} active task(s)`);
        if (activeLeads > 0) activeBlockers.push(`${activeLeads} active originating enquiry(ies)`);
        if (trashedApps > 0) trashedBlockers.push(`${trashedApps} application(s) in Trash`);
        if (trashedDocs > 0) trashedBlockers.push(`${trashedDocs} document(s) in Trash`);
        if (trashedTasks > 0) trashedBlockers.push(`${trashedTasks} task(s) in Trash`);
        if (unknownDocs > 0) activeBlockers.push(`${unknownDocs} linked document(s)`);

        if (activeBlockers.length > 0 || trashedBlockers.length > 0) {
          const details: string[] = [];
          if (activeBlockers.length > 0) {
            details.push(`still has ${activeBlockers.join(", ")} (move to Trash or unlink first)`);
          }
          if (trashedBlockers.length > 0) {
            details.push(
              `still has ${trashedBlockers.join(", ")} (permanently delete those from Settings → Trash first)`,
            );
          }
          return {
            status: "blocked",
            reason: `Cannot permanently delete student ${existing.reference} because it ${details.join(" and ")}.`,
          };
        }

        // Only unlink trashed originating enquiries (active enquiries are blocked above).
        // Required so Lead_convertedStudentId_organizationId_fkey (ON DELETE RESTRICT)
        // does not deadlock permanent cleanup when both records are in Trash.
        const unlinkedLeads = await tx.lead.updateMany({
          where: { organizationId, convertedStudentId: id, archivedAt: { not: null } },
          data: { convertedStudentId: null },
        });
        const unlinkedFollowUps = await tx.followUp.updateMany({
          where: {
            organizationId,
            studentId: id,
            OR: [{ leadId: { not: null } }, { taskId: { not: null } }],
          },
          data: { studentId: null },
        });
        const deletedFollowUps = await tx.followUp.deleteMany({
          where: {
            organizationId,
            studentId: id,
            leadId: null,
            taskId: null,
          },
        });

        await tx.student.delete({ where: { id_organizationId: { id, organizationId } } });
        metadata = {
          ...metadata,
          reference: existing.reference,
          fullName: existing.fullName,
          unlinkedConvertedLeads: unlinkedLeads.count,
          unlinkedFollowUps: unlinkedFollowUps.count,
          deletedFollowUps: deletedFollowUps.count,
        };
      } else if (entityType === "lead") {
        const existing = await tx.lead.findFirst({
          where: { id, organizationId, archivedAt: { not: null } },
          select: {
            id: true,
            reference: true,
            fullName: true,
            convertedStudent: {
              select: { id: true, reference: true, archivedAt: true },
            },
          },
        });
        if (!existing) return { status: "not_found" };

        const [tasks, followUps] = await Promise.all([
          tx.task.count({ where: { organizationId, leadId: id } }),
          tx.followUp.count({ where: { organizationId, leadId: id } }),
        ]);
        const blockers: string[] = [];
        if (existing.convertedStudent && existing.convertedStudent.archivedAt === null) {
          blockers.push(`active converted student ${existing.convertedStudent.reference}`);
        }
        if (tasks > 0) blockers.push(`${tasks} task(s)`);
        if (followUps > 0) blockers.push(`${followUps} follow-up(s)`);
        if (blockers.length > 0) {
          return {
            status: "blocked",
            reason: `Cannot permanently delete enquiry ${existing.reference} because it is still linked to ${blockers.join(", ")}. Move active linked records to Trash or unlink them first.`,
          };
        }

        await tx.lead.delete({ where: { id_organizationId: { id, organizationId } } });
        metadata = { ...metadata, reference: existing.reference, fullName: existing.fullName };
      } else if (entityType === "application") {
        const existing = await tx.application.findFirst({
          where: { id, organizationId, archivedAt: { not: null } },
          select: { id: true, reference: true, university: true, studentId: true },
        });
        if (!existing) return { status: "not_found" };

        // Applications can always be permanently deleted independently of their parent student.
        // Optional document/task links are safely detached without deleting those records.
        const unlinkedDocs = await tx.document.updateMany({
          where: { organizationId, applicationId: id },
          data: { applicationId: null },
        });

        // If an active task only referenced this application, preserve its context by linking it to the student.
        const reattachedTasks = await tx.task.updateMany({
          where: {
            organizationId,
            applicationId: id,
            archivedAt: null,
            studentId: null,
            leadId: null,
          },
          data: {
            studentId: existing.studentId,
            applicationId: null,
          },
        });
        const unlinkedTasks = await tx.task.updateMany({
          where: { organizationId, applicationId: id },
          data: { applicationId: null },
        });

        await tx.application.delete({ where: { id_organizationId: { id, organizationId } } });
        metadata = {
          ...metadata,
          reference: existing.reference,
          university: existing.university,
          unlinkedDocuments: unlinkedDocs.count,
          unlinkedTasks: reattachedTasks.count + unlinkedTasks.count,
        };
      } else if (entityType === "task") {
        const existing = await tx.task.findFirst({
          where: { id, organizationId, archivedAt: { not: null } },
          select: { id: true, title: true },
        });
        if (!existing) return { status: "not_found" };

        // Tasks can always be permanently deleted independently of their linked student or application.
        // Preserve follow-ups still attached to a student/enquiry; remove task-only follow-ups so none are orphaned.
        const unlinkedFollowUps = await tx.followUp.updateMany({
          where: {
            organizationId,
            taskId: id,
            OR: [{ studentId: { not: null } }, { leadId: { not: null } }],
          },
          data: { taskId: null },
        });
        const deletedFollowUps = await tx.followUp.deleteMany({
          where: {
            organizationId,
            taskId: id,
            studentId: null,
            leadId: null,
          },
        });

        await tx.task.delete({ where: { id_organizationId: { id, organizationId } } });
        metadata = {
          ...metadata,
          title: existing.title,
          unlinkedFollowUps: unlinkedFollowUps.count,
          deletedFollowUps: deletedFollowUps.count,
        };
      } else {
        const existing = await tx.document.findFirst({
          where: { id, organizationId, archivedAt: { not: null } },
          select: { id: true, originalName: true, storageKey: true },
        });
        if (!existing) return { status: "not_found" };

        await tx.document.delete({ where: { id_organizationId: { id, organizationId } } });
        storageKey = existing.storageKey;
        metadata = { ...metadata, originalName: existing.originalName };
      }

      // Clean up dangling favorites and recents so lists never reference deleted records.
      await tx.userFavorite.deleteMany({
        where: { organizationId, entityType: entityLabel, entityId: id },
      });
      await tx.recentRecordView.deleteMany({
        where: { organizationId, entityType: entityLabel, entityId: id },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: `${moduleName}.permanently_deleted`,
          entityType: entityLabel,
          entityId: id,
          metadata: metadata as Prisma.InputJsonObject,
        },
      });

      return { status: "deleted", storageKey };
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
    mode: "archive" | "restore",
  ) {
    const stateFilter = mode === "archive" ? { archivedAt: null } : { archivedAt: { not: null } };
    const whereBase = { id, organizationId, ...stateFilter, ...scopeWhere };
    const data = { archivedAt, archivedByUserId };

    if (entityType === "student") {
      const existing = await tx.student.findFirst({
        where: whereBase as Prisma.StudentWhereInput,
        select: {
          id: true,
          ...(mode === "restore" ? { sourceLeadId: true } : {}),
        },
      });
      if (!existing) {
        throw new NotFoundException(
          mode === "archive" ? "Student not found" : "Student not found in Trash",
        );
      }
      let linkedLead: { reference: string; archivedAt: Date | null } | null = null;
      if (mode === "restore" && "sourceLeadId" in existing && existing.sourceLeadId) {
        const linked = await tx.lead.findFirst({
          where: { organizationId, convertedStudentId: existing.id },
          select: { reference: true, archivedAt: true },
        });
        linkedLead = linked ?? null;
      }
      const updated = await tx.student.update({
        where: { id_organizationId: { id: existing.id, organizationId } },
        data,
        select: { id: true, fullName: true, archivedAt: true, archivedByUserId: true },
      });
      return {
        entityType,
        ...updated,
        ...(mode === "restore" && linkedLead?.archivedAt
          ? {
              linkedRecordArchived: true,
              linkedEntityType: "lead" as const,
              linkedEntityReference: linkedLead.reference,
            }
          : {}),
      };
    }

    if (entityType === "lead") {
      const existing = await tx.lead.findFirst({
        where: whereBase as Prisma.LeadWhereInput,
        select: {
          id: true,
          ...(mode === "restore" ? { convertedStudentId: true } : {}),
        },
      });
      if (!existing) {
        throw new NotFoundException(
          mode === "archive" ? "Enquiry not found" : "Enquiry not found in Trash",
        );
      }
      let linkedStudent: { reference: string; archivedAt: Date | null } | null = null;
      if (mode === "restore" && "convertedStudentId" in existing && existing.convertedStudentId) {
        const linked = await tx.student.findFirst({
          where: { id: existing.convertedStudentId, organizationId },
          select: { reference: true, archivedAt: true },
        });
        linkedStudent = linked ?? null;
      }
      const updated = await tx.lead.update({
        where: { id_organizationId: { id: existing.id, organizationId } },
        data,
        select: { id: true, fullName: true, archivedAt: true, archivedByUserId: true },
      });
      return {
        entityType,
        ...updated,
        ...(mode === "restore" && linkedStudent?.archivedAt
          ? {
              linkedRecordArchived: true,
              linkedEntityType: "student" as const,
              linkedEntityReference: linkedStudent.reference,
            }
          : {}),
      };
    }

    if (entityType === "application") {
      const existing = await tx.application.findFirst({
        where: whereBase as Prisma.ApplicationWhereInput,
        select: { id: true, student: { select: { archivedAt: true } } },
      });
      if (!existing) {
        throw new NotFoundException(
          mode === "archive" ? "Application not found" : "Application not found in Trash",
        );
      }
      const updated = await tx.application.update({
        where: { id_organizationId: { id: existing.id, organizationId } },
        data,
        select: { id: true, university: true, archivedAt: true, archivedByUserId: true },
      });
      return {
        entityType,
        ...updated,
        ...(mode === "restore" && existing.student?.archivedAt ? { parentArchived: true } : {}),
      };
    }

    if (entityType === "task") {
      const existing = await tx.task.findFirst({
        where: whereBase as Prisma.TaskWhereInput,
        select: { id: true },
      });
      if (!existing) {
        throw new NotFoundException(
          mode === "archive" ? "Task not found" : "Task not found in Trash",
        );
      }
      const updated = await tx.task.update({
        where: { id_organizationId: { id: existing.id, organizationId } },
        data,
        select: { id: true, title: true, archivedAt: true, archivedByUserId: true },
      });
      return { entityType, ...updated };
    }

    const existing = await tx.document.findFirst({
      where: {
        id,
        organizationId,
        ...stateFilter,
        student: scopeWhere as Prisma.StudentWhereInput,
      },
      select: { id: true, student: { select: { archivedAt: true } } },
    });
    if (!existing) {
      throw new NotFoundException(
        mode === "archive" ? "Document not found" : "Document not found in Trash",
      );
    }
    const updated = await tx.document.update({
      where: { id_organizationId: { id: existing.id, organizationId } },
      data,
      select: { id: true, originalName: true, archivedAt: true, archivedByUserId: true },
    });
    return {
      entityType,
      ...updated,
      ...(mode === "restore" && existing.student?.archivedAt ? { parentArchived: true } : {}),
    };
  }
}
