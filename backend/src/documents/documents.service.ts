import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { DocumentStatus, Prisma } from "../generated/prisma/client";
import { AccessScopeService } from "../auth/access-scope.service";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import {
  DOCUMENT_ARCHIVE_MIGRATION_NOTICE,
  isMissingDocumentArchiveColumnError,
} from "../common/prisma-schema-compat";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { DocumentStorageService } from "../storage/document-storage.service";
import {
  AddDocumentNoteDto,
  ListDocumentsQueryDto,
  UpdateDocumentDto,
  UploadDocumentDto,
} from "./documents.dto";

export interface UploadedFilePayload {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

const documentSelect = {
  id: true,
  organizationId: true,
  studentId: true,
  applicationId: true,
  category: true,
  originalName: true,
  mimeType: true,
  sizeBytes: true,
  sha256: true,
  storageProvider: true,
  status: true,
  description: true,
  uploadedByUserId: true,
  createdAt: true,
  updatedAt: true,
  student: {
    select: { id: true, reference: true, fullName: true },
  },
  application: {
    select: { id: true, reference: true, university: true, program: true },
  },
  uploadedBy: {
    select: { id: true, firstName: true, lastName: true },
  },
  statusHistory: {
    select: {
      id: true,
      status: true,
      note: true,
      changedAt: true,
      changedBy: { select: { id: true, firstName: true, lastName: true } },
    },
    orderBy: [{ changedAt: "desc" }],
  },
  reviewNotes: {
    select: {
      id: true,
      note: true,
      createdAt: true,
      createdBy: { select: { id: true, firstName: true, lastName: true } },
    },
    orderBy: [{ createdAt: "desc" }],
  },
} satisfies Prisma.DocumentSelect;

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: AccessScopeService,
    private readonly storage: DocumentStorageService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  private async runWithDocArchiveFallback<T>(
    operation: (includeDocArchiveFilter: boolean) => Promise<T>,
  ): Promise<T> {
    try {
      return await operation(true);
    } catch (error) {
      if (!isMissingDocumentArchiveColumnError(error)) {
        throw error;
      }
      this.logger.warn(
        "Document.archivedAt column is missing; falling back to query without document archive filter until migration is applied.",
      );
      return operation(false);
    }
  }

  async list(actor: AuthenticatedUser, query: ListDocumentsQueryDto) {
    const studentScope = (await this.scope.buildRecordWhere(
      actor,
      "students",
      "view",
    )) as Prisma.StudentWhereInput;

    const search = query.search?.trim();
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;

    const [total, data] = await this.runWithDocArchiveFallback((includeArchive) => {
      const where: Prisma.DocumentWhereInput = {
        organizationId: actor.organizationId,
        ...(includeArchive ? { archivedAt: null } : {}),
        student: { archivedAt: null, ...studentScope },
        ...(query.studentId ? { studentId: query.studentId } : {}),
        ...(query.applicationId ? { applicationId: query.applicationId } : {}),
        ...(query.category ? { category: query.category } : {}),
        ...(query.status ? { status: query.status } : {}),
      };
      if (search) {
        where.OR = [
          { originalName: { contains: search } },
          { category: { contains: search } },
          { description: { contains: search } },
          { student: { fullName: { contains: search } } },
          { student: { reference: { contains: search } } },
        ];
      }
      return this.prisma.$transaction([
        this.prisma.document.count({ where }),
        this.prisma.document.findMany({
          where,
          select: documentSelect,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
      ]);
    });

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

  async findOne(actor: AuthenticatedUser, documentId: string) {
    const studentScope = (await this.scope.buildRecordWhere(
      actor,
      "students",
      "view",
    )) as Prisma.StudentWhereInput;

    const doc = await this.runWithDocArchiveFallback((includeArchive) =>
      this.prisma.document.findFirst({
        where: {
          id: documentId,
          organizationId: actor.organizationId,
          ...(includeArchive ? { archivedAt: null } : {}),
          student: { archivedAt: null, ...studentScope },
        },
        select: documentSelect,
      }),
    );
    if (!doc) {
      throw new NotFoundException("Document not found");
    }
    return doc;
  }

  async upload(
    actor: AuthenticatedUser,
    dto: UploadDocumentDto,
    file: UploadedFilePayload | undefined,
  ) {
    if (!file) {
      throw new BadRequestException("Attach a file to upload.");
    }

    const studentScope = (await this.scope.buildRecordWhere(
      actor,
      "students",
      "update",
    )) as Prisma.StudentWhereInput;

    const student = await this.prisma.student.findFirst({
      where: {
        AND: [
          {
            id: dto.studentId,
            organizationId: actor.organizationId,
            archivedAt: null,
          },
          studentScope,
        ],
      },
      select: { id: true, reference: true },
    });
    if (!student) {
      throw new NotFoundException("Student not found or outside your permitted scope.");
    }

    if (dto.applicationId) {
      const app = await this.prisma.application.findFirst({
        where: {
          id: dto.applicationId,
          organizationId: actor.organizationId,
          studentId: student.id,
          archivedAt: null,
        },
        select: { id: true },
      });
      if (!app) {
        throw new BadRequestException(
          "Selected application does not belong to this student.",
        );
      }
    }

    const stored = await this.storage.save(actor.organizationId, file);

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const created = await transaction.document.create({
          data: {
            organizationId: actor.organizationId,
            studentId: student.id,
            applicationId: dto.applicationId ?? null,
            category: dto.category.trim(),
            originalName: stored.originalName,
            mimeType: stored.mimeType,
            sizeBytes: stored.sizeBytes,
            sha256: stored.sha256,
            storageProvider: stored.storageProvider,
            storageKey: stored.storageKey,
            status: DocumentStatus.UPLOADED,
            description: dto.description?.trim() || null,
            uploadedByUserId: actor.id,
          },
          select: { id: true },
        });

        await transaction.documentStatusHistory.create({
          data: {
            organizationId: actor.organizationId,
            documentId: created.id,
            status: DocumentStatus.UPLOADED,
            note: "Document uploaded",
            changedById: actor.id,
          },
        });

        await transaction.auditLog.create({
          data: {
            organizationId: actor.organizationId,
            actorUserId: actor.id,
            action: "document.uploaded",
            entityType: "Document",
            entityId: created.id,
            metadata: {
              studentId: student.id,
              category: dto.category.trim(),
              originalName: stored.originalName,
              sizeBytes: stored.sizeBytes,
            } satisfies Prisma.InputJsonObject,
          },
        });

        return transaction.document.findFirstOrThrow({
          where: { id: created.id, organizationId: actor.organizationId },
          select: documentSelect,
        });
      });
    } catch (error) {
      await this.storage.delete(stored.storageKey).catch(() => undefined);
      throw error;
    }
  }

  async openDownload(
    actor: AuthenticatedUser,
    documentId: string,
    mode: "download" | "preview" = "download",
  ) {
    const studentScope = (await this.scope.buildRecordWhere(
      actor,
      "students",
      "view",
    )) as Prisma.StudentWhereInput;

    const doc = await this.runWithDocArchiveFallback((includeArchive) =>
      this.prisma.document.findFirst({
        where: {
          id: documentId,
          organizationId: actor.organizationId,
          ...(includeArchive ? { archivedAt: null } : {}),
          student: { archivedAt: null, ...studentScope },
        },
        select: {
          id: true,
          originalName: true,
          mimeType: true,
          storageKey: true,
        },
      }),
    );
    if (!doc) {
      throw new NotFoundException("Document not found");
    }

    let fileData: Awaited<ReturnType<DocumentStorageService["openReadStream"]>>;
    try {
      fileData = await this.storage.openReadStream(doc.storageKey);
    } catch (error) {
      if (error instanceof NotFoundException) {
        this.logger.warn(
          `Stored file unavailable for document ${doc.id} (storageKey=${doc.storageKey}): ${error.message}`,
        );
        if (error.message.includes("permissions")) {
          throw error;
        }
        throw new NotFoundException(
          "Stored document file is unavailable on the server. It may have been moved or removed from storage.",
        );
      }
      throw error;
    }

    try {
      await this.prisma.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: mode === "preview" ? "document.viewed" : "document.downloaded",
          entityType: "Document",
          entityId: doc.id,
          metadata: { originalName: doc.originalName } satisfies Prisma.InputJsonObject,
        },
      });
    } catch (error) {
      fileData.stream.destroy();
      throw error;
    }

    return {
      stream: fileData.stream,
      sizeBytes: fileData.sizeBytes,
      mimeType: doc.mimeType,
      originalName: doc.originalName,
    };
  }

  async update(
    actor: AuthenticatedUser,
    documentId: string,
    dto: UpdateDocumentDto,
  ) {
    const studentScope = (await this.scope.buildRecordWhere(
      actor,
      "students",
      "view",
    )) as Prisma.StudentWhereInput;

    const existing = await this.runWithDocArchiveFallback((includeArchive) =>
      this.prisma.document.findFirst({
        where: {
          id: documentId,
          organizationId: actor.organizationId,
          ...(includeArchive ? { archivedAt: null } : {}),
          student: { archivedAt: null, ...studentScope },
        },
        select: {
          id: true,
          studentId: true,
          status: true,
          category: true,
          uploadedByUserId: true,
          student: { select: { reference: true, assignedEmployeeId: true } },
        },
      }),
    );
    if (!existing) {
      throw new NotFoundException("Document not found");
    }

    if (
      dto.status !== undefined &&
      !this.scope.isAdministrator(actor) &&
      !actor.permissions.includes("documents.review")
    ) {
      throw new ForbiddenException("You do not have permission to review documents.");
    }

    if (dto.applicationId) {
      const app = await this.prisma.application.findFirst({
        where: {
          id: dto.applicationId,
          organizationId: actor.organizationId,
          studentId: existing.studentId,
          archivedAt: null,
        },
        select: { id: true },
      });
      if (!app) {
        throw new BadRequestException(
          "Selected application does not belong to this student.",
        );
      }
    }

    const statusChanged = dto.status !== undefined && dto.status !== existing.status;

    const result = await this.prisma.$transaction(async (transaction) => {
      await transaction.document.update({
        where: {
          id_organizationId: {
            id: existing.id,
            organizationId: actor.organizationId,
          },
        },
        data: {
          ...(dto.category !== undefined ? { category: dto.category.trim() } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description?.trim() || null }
            : {}),
          ...(dto.applicationId !== undefined
            ? { applicationId: dto.applicationId }
            : {}),
        },
      });

      if (statusChanged && dto.status) {
        await transaction.documentStatusHistory.create({
          data: {
            organizationId: actor.organizationId,
            documentId: existing.id,
            status: dto.status,
            note: dto.note?.trim() || null,
            changedById: actor.id,
          },
        });
      }

      if (dto.note?.trim()) {
        await transaction.documentReviewNote.create({
          data: {
            organizationId: actor.organizationId,
            documentId: existing.id,
            note: dto.note.trim(),
            createdById: actor.id,
          },
        });
      }

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "document.updated",
          entityType: "Document",
          entityId: existing.id,
          metadata: {
            updatedFields: Object.keys(dto),
          } satisfies Prisma.InputJsonObject,
        },
      });

      return transaction.document.findFirstOrThrow({
        where: { id: existing.id, organizationId: actor.organizationId },
        select: documentSelect,
      });
    });

    if (statusChanged && dto.status) {
      const recipients = new Set<string>();
      if (existing.uploadedByUserId) recipients.add(existing.uploadedByUserId);
      if (existing.student?.assignedEmployeeId) {
        recipients.add(existing.student.assignedEmployeeId);
      }
      recipients.delete(actor.id);

      const categoryLabel = dto.category?.trim() || existing.category;
      const studentRef = existing.student?.reference ?? "student record";
      const statusLabel = String(dto.status).replaceAll("_", " ").toLowerCase();

      for (const userId of recipients) {
        await this.notifications?.notifySafe({
          organizationId: actor.organizationId,
          userId,
          title: "Document status updated",
          message: `A ${categoryLabel} document for ${studentRef} is now ${statusLabel}.`,
          entityType: "Document",
          entityId: existing.id,
          preferenceKey: "documentStatusUpdates",
          dedupeMatchMessage: true,
        });
      }
    }

    return result;
  }

  async addNote(
    actor: AuthenticatedUser,
    documentId: string,
    dto: AddDocumentNoteDto,
  ) {
    const studentScope = (await this.scope.buildRecordWhere(
      actor,
      "students",
      "view",
    )) as Prisma.StudentWhereInput;

    const existing = await this.runWithDocArchiveFallback((includeArchive) =>
      this.prisma.document.findFirst({
        where: {
          id: documentId,
          organizationId: actor.organizationId,
          ...(includeArchive ? { archivedAt: null } : {}),
          student: { archivedAt: null, ...studentScope },
        },
        select: { id: true },
      }),
    );
    if (!existing) {
      throw new NotFoundException("Document not found");
    }

    return this.prisma.$transaction(async (transaction) => {
      await transaction.documentReviewNote.create({
        data: {
          organizationId: actor.organizationId,
          documentId: existing.id,
          note: dto.note.trim(),
          createdById: actor.id,
        },
      });

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "document.note_added",
          entityType: "Document",
          entityId: existing.id,
        },
      });

      return transaction.document.findFirstOrThrow({
        where: { id: existing.id, organizationId: actor.organizationId },
        select: documentSelect,
      });
    });
  }

  async remove(actor: AuthenticatedUser, documentId: string) {
    const studentScope = (await this.scope.buildRecordWhere(
      actor,
      "students",
      "update",
    )) as Prisma.StudentWhereInput;

    try {
      const existing = await this.prisma.document.findFirst({
        where: {
          id: documentId,
          organizationId: actor.organizationId,
          archivedAt: null,
          student: { archivedAt: null, ...studentScope },
        },
        select: { id: true, originalName: true },
      });
      if (!existing) {
        throw new NotFoundException("Document not found");
      }

      const now = new Date();
      await this.prisma.$transaction(async (transaction) => {
        await transaction.document.update({
          where: {
            id_organizationId: {
              id: existing.id,
              organizationId: actor.organizationId,
            },
          },
          data: {
            archivedAt: now,
            archivedByUserId: actor.id,
          },
        });

        await transaction.auditLog.create({
          data: {
            organizationId: actor.organizationId,
            actorUserId: actor.id,
            action: "documents.archived",
            entityType: "Document",
            entityId: existing.id,
            metadata: {
              originalName: existing.originalName,
              archivedAt: now.toISOString(),
            } satisfies Prisma.InputJsonObject,
          },
        });
      });

      return {
        deleted: true,
        archived: true,
        id: existing.id,
      };
    } catch (error) {
      if (isMissingDocumentArchiveColumnError(error)) {
        throw new ServiceUnavailableException(DOCUMENT_ARCHIVE_MIGRATION_NOTICE);
      }
      throw error;
    }
  }
}
