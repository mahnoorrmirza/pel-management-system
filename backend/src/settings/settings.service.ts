import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  CustomFieldEntity,
  CustomFieldType,
  Prisma,
  SystemOptionGroup,
} from "../generated/prisma/client";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { PrismaService } from "../prisma/prisma.service";
import {
  CreateCustomFieldDto,
  CreateSystemOptionDto,
  ListOptionsQueryDto,
  UpdateCustomFieldDto,
  UpdateOrganizationSettingsDto,
  UpdateSystemOptionDto,
  UpdateUserPreferencesDto,
} from "./settings.dto";

const DEFAULT_BUILT_IN_OPTIONS: Record<SystemOptionGroup, string[]> = {
  [SystemOptionGroup.COUNTRIES]: [
    "Austria",
    "Czech Republic",
    "Denmark",
    "Finland",
    "France",
    "Germany",
    "Italy",
    "Netherlands",
    "Norway",
    "Sweden",
    "United Kingdom",
    "Ireland",
    "Hungary",
    "Canada",
    "Australia",
    "United States",
  ],
  [SystemOptionGroup.UNIVERSITIES]: [],
  [SystemOptionGroup.DEGREE_LEVELS]: [
    "Foundation",
    "Bachelors",
    "Masters",
    "PhD",
    "Diploma",
  ],
  [SystemOptionGroup.INTAKES]: [
    "January 2027",
    "May 2027",
    "September 2027",
    "January 2028",
  ],
  [SystemOptionGroup.APPLICATION_STATUSES]: [
    "Draft",
    "Documents Pending",
    "Submitted",
    "Under Review",
    "Conditional Offer",
    "Unconditional Offer",
    "Rejected",
    "Withdrawn",
  ],
  [SystemOptionGroup.LEAD_SOURCES]: [
    "Walk-in",
    "Phone Call",
    "WhatsApp",
    "Website",
    "Social Media",
    "Referral",
    "Event",
  ],
  [SystemOptionGroup.LEAD_STATUSES]: [
    "New",
    "Contacted",
    "Follow-up Needed",
    "Qualified",
    "Converted",
    "Lost",
  ],
  [SystemOptionGroup.DOCUMENT_CATEGORIES]: [
    "Passport",
    "Academic Transcripts",
    "Degree / Certificate",
    "IELTS / English Test",
    "CV / Resume",
    "Statement of Purpose",
    "Reference Letter",
    "Financial Documents",
    "Offer Letter",
    "Visa Documents",
    "Other",
  ],
  [SystemOptionGroup.TASK_CATEGORIES]: [
    "Lead Follow-up",
    "Student Follow-up",
    "Documents",
    "Application",
    "Visa",
    "General",
  ],
};

const PROTECTED_OPTION_VALUES: Partial<Record<SystemOptionGroup, Set<string>>> = {
  [SystemOptionGroup.APPLICATION_STATUSES]: new Set([
    "Draft",
    "Documents Pending",
    "Submitted",
    "Under Review",
    "Conditional Offer",
    "Unconditional Offer",
    "Rejected",
    "Withdrawn",
  ]),
  [SystemOptionGroup.LEAD_STATUSES]: new Set([
    "New",
    "Contacted",
    "Follow-up Needed",
    "Qualified",
    "Converted",
    "Lost",
  ]),
};

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getAll(actor: AuthenticatedUser) {
    await this.ensureBuiltInOptions(actor.organizationId);

    const [organization, user, options, customFields] = await Promise.all([
      this.prisma.organization.findUniqueOrThrow({
        where: { id: actor.organizationId },
        select: { id: true, name: true, slug: true, settings: true, updatedAt: true },
      }),
      this.prisma.user.findUniqueOrThrow({
        where: { id: actor.id },
        select: { id: true, preferences: true },
      }),
      this.prisma.systemOption.findMany({
        where: { organizationId: actor.organizationId },
        orderBy: [{ group: "asc" }, { sortOrder: "asc" }, { label: "asc" }],
      }),
      this.prisma.customFieldDefinition.findMany({
        where: { organizationId: actor.organizationId },
        orderBy: [{ entityType: "asc" }, { sortOrder: "asc" }, { label: "asc" }],
      }),
    ]);

    return {
      organization,
      preferences: user.preferences ?? {},
      options,
      customFields,
    };
  }

  async updateOrganization(
    actor: AuthenticatedUser,
    dto: UpdateOrganizationSettingsDto,
  ) {
    if (!dto.name && !dto.settings) {
      throw new BadRequestException("Provide at least one setting to update.");
    }

    const updated = await this.prisma.$transaction(async (transaction) => {
      const current = await transaction.organization.findUniqueOrThrow({
        where: { id: actor.organizationId },
        select: { settings: true },
      });

      const mergedSettings = dto.settings
        ? {
            ...((current.settings && typeof current.settings === "object"
              ? (current.settings as Record<string, unknown>)
              : {})),
            ...dto.settings,
          }
        : undefined;

      const org = await transaction.organization.update({
        where: { id: actor.organizationId },
        data: {
          ...(dto.name ? { name: dto.name.trim() } : {}),
          ...(mergedSettings !== undefined
            ? { settings: mergedSettings as Prisma.InputJsonValue }
            : {}),
        },
        select: { id: true, name: true, slug: true, settings: true, updatedAt: true },
      });

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "settings.organization_updated",
          entityType: "Organization",
          entityId: actor.organizationId,
          metadata: {
            updatedFields: Object.keys(dto),
          } satisfies Prisma.InputJsonObject,
        },
      });

      return org;
    });

    return updated;
  }

  async updatePreferences(
    actor: AuthenticatedUser,
    dto: UpdateUserPreferencesDto,
  ) {
    const current = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.id },
      select: { preferences: true },
    });

    const merged = {
      ...(current.preferences && typeof current.preferences === "object"
        ? (current.preferences as Record<string, unknown>)
        : {}),
      ...dto.preferences,
    };

    const user = await this.prisma.user.update({
      where: { id: actor.id },
      data: { preferences: merged as Prisma.InputJsonValue },
      select: { id: true, preferences: true },
    });

    return user.preferences ?? {};
  }

  async listOptions(actor: AuthenticatedUser, query: ListOptionsQueryDto) {
    await this.ensureBuiltInOptions(actor.organizationId);

    return this.prisma.systemOption.findMany({
      where: {
        organizationId: actor.organizationId,
        ...(query.group ? { group: query.group } : {}),
        ...(query.includeInactive ? {} : { isActive: true }),
      },
      orderBy: [{ group: "asc" }, { sortOrder: "asc" }, { label: "asc" }],
    });
  }

  async createOption(actor: AuthenticatedUser, dto: CreateSystemOptionDto) {
    const value = (dto.value?.trim() || dto.label.trim()).slice(0, 120);

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const option = await transaction.systemOption.create({
          data: {
            organizationId: actor.organizationId,
            group: dto.group,
            label: dto.label.trim(),
            value,
            sortOrder: dto.sortOrder ?? 0,
            isBuiltIn: false,
            isActive: true,
          },
        });

        await transaction.auditLog.create({
          data: {
            organizationId: actor.organizationId,
            actorUserId: actor.id,
            action: "settings.option_created",
            entityType: "SystemOption",
            entityId: option.id,
            metadata: {
              group: option.group,
              label: option.label,
            } satisfies Prisma.InputJsonObject,
          },
        });

        return option;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException("That option already exists in this list.");
      }
      throw error;
    }
  }

  async updateOption(
    actor: AuthenticatedUser,
    optionId: string,
    dto: UpdateSystemOptionDto,
  ) {
    const existing = await this.prisma.systemOption.findFirst({
      where: { id: optionId, organizationId: actor.organizationId },
    });
    if (!existing) {
      throw new NotFoundException("Option not found");
    }

    if (
      existing.isBuiltIn &&
      PROTECTED_OPTION_VALUES[existing.group]?.has(existing.value) &&
      dto.isActive === false
    ) {
      throw new BadRequestException(
        "Built-in workflow statuses cannot be deactivated.",
      );
    }

    return this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.systemOption.update({
        where: { id: existing.id },
        data: {
          ...(dto.label !== undefined ? { label: dto.label.trim() } : {}),
          ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
      });

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "settings.option_updated",
          entityType: "SystemOption",
          entityId: updated.id,
          metadata: {
            group: updated.group,
            label: updated.label,
          } satisfies Prisma.InputJsonObject,
        },
      });

      return updated;
    });
  }

  async deleteOption(actor: AuthenticatedUser, optionId: string) {
    const existing = await this.prisma.systemOption.findFirst({
      where: { id: optionId, organizationId: actor.organizationId },
    });
    if (!existing) {
      throw new NotFoundException("Option not found");
    }
    if (existing.isBuiltIn) {
      throw new BadRequestException(
        "Built-in options are protected and cannot be deleted.",
      );
    }

    await this.prisma.$transaction(async (transaction) => {
      await transaction.systemOption.delete({ where: { id: existing.id } });
      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "settings.option_deleted",
          entityType: "SystemOption",
          entityId: existing.id,
          metadata: {
            group: existing.group,
            label: existing.label,
          } satisfies Prisma.InputJsonObject,
        },
      });
    });

    return { deleted: true, id: existing.id };
  }

  async listCustomFields(actor: AuthenticatedUser) {
    return this.prisma.customFieldDefinition.findMany({
      where: { organizationId: actor.organizationId },
      orderBy: [{ entityType: "asc" }, { sortOrder: "asc" }, { label: "asc" }],
    });
  }

  async createCustomField(actor: AuthenticatedUser, dto: CreateCustomFieldDto) {
    if (
      (dto.fieldType === CustomFieldType.SELECT ||
        dto.fieldType === CustomFieldType.MULTI_SELECT) &&
      (!dto.options || dto.options.filter((o) => o.trim()).length === 0)
    ) {
      throw new BadRequestException(
        "Select fields require at least one option.",
      );
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const created = await transaction.customFieldDefinition.create({
          data: {
            organizationId: actor.organizationId,
            entityType: dto.entityType ?? CustomFieldEntity.STUDENT,
            key: dto.key.trim().toLowerCase(),
            label: dto.label.trim(),
            fieldType: dto.fieldType,
            options: dto.options
              ? (dto.options.map((o) => o.trim()).filter(Boolean) as Prisma.InputJsonValue)
              : Prisma.JsonNull,
            required: dto.required ?? false,
            sortOrder: dto.sortOrder ?? 0,
            isActive: true,
          },
        });

        await transaction.auditLog.create({
          data: {
            organizationId: actor.organizationId,
            actorUserId: actor.id,
            action: "settings.custom_field_created",
            entityType: "CustomFieldDefinition",
            entityId: created.id,
            metadata: { key: created.key, label: created.label } satisfies Prisma.InputJsonObject,
          },
        });

        return created;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException(
          "A custom field with that key already exists.",
        );
      }
      throw error;
    }
  }

  async updateCustomField(
    actor: AuthenticatedUser,
    fieldId: string,
    dto: UpdateCustomFieldDto,
  ) {
    const existing = await this.prisma.customFieldDefinition.findFirst({
      where: { id: fieldId, organizationId: actor.organizationId },
    });
    if (!existing) {
      throw new NotFoundException("Custom field not found");
    }

    const nextType = dto.fieldType ?? existing.fieldType;
    const rawOptions =
      dto.options !== undefined
        ? dto.options
        : Array.isArray(existing.options)
          ? existing.options
          : [];
    const normalizedOptions = Array.isArray(rawOptions)
      ? rawOptions
          .filter((o): o is string => typeof o === "string")
          .map((o) => o.trim())
          .filter(Boolean)
      : [];

    if (
      (nextType === CustomFieldType.SELECT ||
        nextType === CustomFieldType.MULTI_SELECT) &&
      normalizedOptions.length === 0
    ) {
      throw new BadRequestException(
        "Select fields require at least one option.",
      );
    }

    return this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.customFieldDefinition.update({
        where: { id: existing.id },
        data: {
          ...(dto.label !== undefined ? { label: dto.label.trim() } : {}),
          ...(dto.fieldType !== undefined ? { fieldType: dto.fieldType } : {}),
          ...(dto.options !== undefined
            ? {
                options: dto.options
                  ? (dto.options.map((o) => o.trim()).filter(Boolean) as Prisma.InputJsonValue)
                  : Prisma.JsonNull,
              }
            : {}),
          ...(dto.required !== undefined ? { required: dto.required } : {}),
          ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
      });

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "settings.custom_field_updated",
          entityType: "CustomFieldDefinition",
          entityId: updated.id,
          metadata: { key: updated.key } satisfies Prisma.InputJsonObject,
        },
      });

      return updated;
    });
  }

  async deleteCustomField(actor: AuthenticatedUser, fieldId: string) {
    const existing = await this.prisma.customFieldDefinition.findFirst({
      where: { id: fieldId, organizationId: actor.organizationId },
    });
    if (!existing) {
      throw new NotFoundException("Custom field not found");
    }

    await this.prisma.$transaction(async (transaction) => {
      await transaction.customFieldDefinition.delete({ where: { id: existing.id } });
      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "settings.custom_field_deleted",
          entityType: "CustomFieldDefinition",
          entityId: existing.id,
          metadata: { key: existing.key } satisfies Prisma.InputJsonObject,
        },
      });
    });

    return { deleted: true, id: existing.id };
  }

  private async ensureBuiltInOptions(organizationId: string) {
    const existingCount = await this.prisma.systemOption.count({
      where: { organizationId, isBuiltIn: true },
    });
    if (existingCount > 0) return;

    const rows: Prisma.SystemOptionCreateManyInput[] = [];
    for (const [group, values] of Object.entries(DEFAULT_BUILT_IN_OPTIONS)) {
      values.forEach((value, idx) => {
        rows.push({
          organizationId,
          group: group as SystemOptionGroup,
          label: value,
          value,
          sortOrder: idx,
          isBuiltIn: true,
          isActive: true,
        });
      });
    }
    if (rows.length > 0) {
      await this.prisma.systemOption.createMany({
        data: rows,
        skipDuplicates: true,
      });
    }
  }
}
