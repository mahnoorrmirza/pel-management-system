import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "../generated/prisma/client";
import { AccessScopeService } from "../auth/access-scope.service";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { isMissingDocumentArchiveColumnError } from "../common/prisma-schema-compat";
import { PrismaService } from "../prisma/prisma.service";
import {
  CreateSavedFilterDto,
  RecordRecentViewDto,
  ToggleFavoriteDto,
  WORKSPACE_ENTITY_TYPES,
  WORKSPACE_FILTER_MODULES,
  WorkspaceEntityType,
  WorkspaceFilterModule,
} from "./workspace.dto";

const MAX_RECENT_VIEWS = 20;
const MAX_SAVED_FILTERS_PER_MODULE = 25;

@Injectable()
export class WorkspaceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: AccessScopeService,
  ) {}

  private async resolveAccessibleLabel(
    actor: AuthenticatedUser,
    entityType: WorkspaceEntityType,
    entityId: string,
  ): Promise<string> {
    if (entityType === "Student") {
      const scopeWhere = await this.scope.buildRecordWhere(actor, "students", "view");
      const record = await this.prisma.student.findFirst({
        where: {
          id: entityId,
          organizationId: actor.organizationId,
          archivedAt: null,
          ...(scopeWhere as Prisma.StudentWhereInput),
        },
        select: { fullName: true, reference: true },
      });
      if (!record) throw new NotFoundException("Student not found");
      return `${record.fullName} (${record.reference})`.slice(0, 200);
    }

    if (entityType === "Lead") {
      const scopeWhere = await this.scope.buildRecordWhere(actor, "leads", "view");
      const record = await this.prisma.lead.findFirst({
        where: {
          id: entityId,
          organizationId: actor.organizationId,
          archivedAt: null,
          ...(scopeWhere as Prisma.LeadWhereInput),
        },
        select: { fullName: true, reference: true },
      });
      if (!record) throw new NotFoundException("Lead not found");
      return `${record.fullName} (${record.reference})`.slice(0, 200);
    }

    if (entityType === "Application") {
      const scopeWhere = await this.scope.buildRecordWhere(actor, "applications", "view");
      const record = await this.prisma.application.findFirst({
        where: {
          id: entityId,
          organizationId: actor.organizationId,
          archivedAt: null,
          ...(scopeWhere as Prisma.ApplicationWhereInput),
        },
        select: { university: true, reference: true },
      });
      if (!record) throw new NotFoundException("Application not found");
      return `${record.university} (${record.reference})`.slice(0, 200);
    }

    if (entityType === "Task") {
      const scopeWhere = await this.scope.buildRecordWhere(actor, "tasks", "view");
      const record = await this.prisma.task.findFirst({
        where: {
          id: entityId,
          organizationId: actor.organizationId,
          archivedAt: null,
          ...(scopeWhere as Prisma.TaskWhereInput),
        },
        select: { title: true },
      });
      if (!record) throw new NotFoundException("Task not found");
      return record.title.slice(0, 200);
    }

    // Document access follows student view scope
    const studentScope = await this.scope.buildRecordWhere(actor, "students", "view");
    const baseDocWhere: Prisma.DocumentWhereInput = {
      id: entityId,
      organizationId: actor.organizationId,
      student: {
        archivedAt: null,
        ...(studentScope as Prisma.StudentWhereInput),
      },
    };
    let doc;
    try {
      doc = await this.prisma.document.findFirst({
        where: { ...baseDocWhere, archivedAt: null },
        select: { originalName: true },
      });
    } catch (error) {
      if (!isMissingDocumentArchiveColumnError(error)) {
        throw error;
      }
      doc = await this.prisma.document.findFirst({
        where: baseDocWhere,
        select: { originalName: true },
      });
    }
    if (!doc) throw new NotFoundException("Document not found");
    return doc.originalName.slice(0, 200);
  }

  async listFavorites(actor: AuthenticatedUser, entityType?: string) {
    if (entityType && !WORKSPACE_ENTITY_TYPES.includes(entityType as WorkspaceEntityType)) {
      throw new BadRequestException("Invalid entityType filter.");
    }

    return this.prisma.userFavorite.findMany({
      where: {
        organizationId: actor.organizationId,
        userId: actor.id,
        ...(entityType ? { entityType } : {}),
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        entityType: true,
        entityId: true,
        label: true,
        createdAt: true,
      },
    });
  }

  async toggleFavorite(actor: AuthenticatedUser, dto: ToggleFavoriteDto) {
    const existing = await this.prisma.userFavorite.findFirst({
      where: {
        organizationId: actor.organizationId,
        userId: actor.id,
        entityType: dto.entityType,
        entityId: dto.entityId,
      },
      select: { id: true },
    });

    if (existing) {
      await this.prisma.userFavorite.delete({ where: { id: existing.id } });
      return { favorited: false, entityType: dto.entityType, entityId: dto.entityId };
    }

    const label = await this.resolveAccessibleLabel(actor, dto.entityType, dto.entityId);
    const created = await this.prisma.userFavorite.create({
      data: {
        organizationId: actor.organizationId,
        userId: actor.id,
        entityType: dto.entityType,
        entityId: dto.entityId,
        label,
      },
      select: {
        id: true,
        entityType: true,
        entityId: true,
        label: true,
        createdAt: true,
      },
    });

    return { favorited: true, favorite: created };
  }

  async listSavedFilters(actor: AuthenticatedUser, module?: string) {
    if (module && !WORKSPACE_FILTER_MODULES.includes(module as WorkspaceFilterModule)) {
      throw new BadRequestException("Invalid module filter.");
    }

    return this.prisma.savedFilter.findMany({
      where: {
        organizationId: actor.organizationId,
        userId: actor.id,
        ...(module ? { module } : {}),
      },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        module: true,
        name: true,
        filters: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async createSavedFilter(actor: AuthenticatedUser, dto: CreateSavedFilterDto) {
    const existingCount = await this.prisma.savedFilter.count({
      where: {
        organizationId: actor.organizationId,
        userId: actor.id,
        module: dto.module,
      },
    });

    if (existingCount >= MAX_SAVED_FILTERS_PER_MODULE) {
      throw new BadRequestException(
        `You can save up to ${MAX_SAVED_FILTERS_PER_MODULE} filters per section.`,
      );
    }

    return this.prisma.savedFilter.create({
      data: {
        organizationId: actor.organizationId,
        userId: actor.id,
        module: dto.module,
        name: dto.name.trim(),
        filters: dto.filters as Prisma.InputJsonValue,
      },
      select: {
        id: true,
        module: true,
        name: true,
        filters: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async deleteSavedFilter(actor: AuthenticatedUser, id: string) {
    const existing = await this.prisma.savedFilter.findFirst({
      where: {
        id,
        organizationId: actor.organizationId,
        userId: actor.id,
      },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException("Saved filter not found");
    }

    await this.prisma.savedFilter.delete({ where: { id: existing.id } });
    return { deleted: true, id: existing.id };
  }

  async listRecentViews(actor: AuthenticatedUser, entityType?: string) {
    if (entityType && !WORKSPACE_ENTITY_TYPES.includes(entityType as WorkspaceEntityType)) {
      throw new BadRequestException("Invalid entityType filter.");
    }

    return this.prisma.recentRecordView.findMany({
      where: {
        organizationId: actor.organizationId,
        userId: actor.id,
        ...(entityType ? { entityType } : {}),
      },
      orderBy: { viewedAt: "desc" },
      take: MAX_RECENT_VIEWS,
      select: {
        id: true,
        entityType: true,
        entityId: true,
        label: true,
        viewedAt: true,
      },
    });
  }

  async recordRecentView(actor: AuthenticatedUser, dto: RecordRecentViewDto) {
    const label = await this.resolveAccessibleLabel(actor, dto.entityType, dto.entityId);
    const now = new Date();

    const upserted = await this.prisma.recentRecordView.upsert({
      where: {
        organizationId_userId_entityType_entityId: {
          organizationId: actor.organizationId,
          userId: actor.id,
          entityType: dto.entityType,
          entityId: dto.entityId,
        },
      },
      update: { label, viewedAt: now },
      create: {
        organizationId: actor.organizationId,
        userId: actor.id,
        entityType: dto.entityType,
        entityId: dto.entityId,
        label,
        viewedAt: now,
      },
      select: {
        id: true,
        entityType: true,
        entityId: true,
        label: true,
        viewedAt: true,
      },
    });

    // Prune older rows beyond MAX_RECENT_VIEWS
    const overflow = await this.prisma.recentRecordView.findMany({
      where: {
        organizationId: actor.organizationId,
        userId: actor.id,
      },
      orderBy: { viewedAt: "desc" },
      skip: MAX_RECENT_VIEWS,
      select: { id: true },
    });

    if (overflow.length > 0) {
      await this.prisma.recentRecordView.deleteMany({
        where: { id: { in: overflow.map((item) => item.id) } },
      });
    }

    return upserted;
  }

  async clearRecentViews(actor: AuthenticatedUser) {
    const deleted = await this.prisma.recentRecordView.deleteMany({
      where: {
        organizationId: actor.organizationId,
        userId: actor.id,
      },
    });
    return { cleared: true, count: deleted.count };
  }
}
