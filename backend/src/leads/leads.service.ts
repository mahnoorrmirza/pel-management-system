import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { Prisma, StudentStatus, TaskPriority, TaskStatus, UserStatus } from "../generated/prisma/client";
import { AccessScopeService } from "../auth/access-scope.service";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { ReferenceSequenceService } from "../common/reference-sequence.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import {
  BulkUpdateLeadsDto,
  ConvertLeadDto,
  CreateLeadDto,
  CreateLeadFollowUpDto,
  FindLeadDuplicatesQueryDto,
  LeadPipelineFilter,
  ListLeadsQueryDto,
  UpdateLeadDto,
} from "./leads.dto";

const leadSelect = {
  id: true,
  organizationId: true,
  reference: true,
  fullName: true,
  phone: true,
  email: true,
  city: true,
  intendedDestination: true,
  intendedDegree: true,
  preferredSubject: true,
  currentEducation: true,
  academicScore: true,
  englishProficiency: true,
  source: true,
  status: true,
  assignedEmployeeId: true,
  createdByUserId: true,
  enquiryDate: true,
  followUpDate: true,
  followUpTaskId: true,
  notes: true,
  convertedStudentId: true,
  convertedAt: true,
  convertedByUserId: true,
  createdAt: true,
  updatedAt: true,
  assignedEmployee: {
    select: { id: true, firstName: true, lastName: true, email: true },
  },
  convertedStudent: {
    select: { id: true, reference: true, fullName: true },
  },
  contactHistory: {
    select: {
      id: true,
      note: true,
      followUpDate: true,
      contactedAt: true,
      author: { select: { id: true, firstName: true, lastName: true } },
    },
    orderBy: [{ contactedAt: "desc" }],
  },
} satisfies Prisma.LeadSelect;

function toDate(value: string | null | undefined): Date | null {
  return value ? new Date(`${value.slice(0, 10)}T00:00:00.000Z`) : null;
}

function getEndOfTodayUtc(): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999),
  );
}

function buildPipelineCondition(pipeline: LeadPipelineFilter): Prisma.LeadWhereInput {
  if (pipeline === "uncontacted") {
    return {
      OR: [{ status: "New" }, { contactHistory: { none: {} } }],
      NOT: { status: { in: ["Converted", "Lost"] } },
    };
  }
  if (pipeline === "followUpDue") {
    return {
      followUpDate: { lte: getEndOfTodayUtc() },
      NOT: { status: { in: ["Converted", "Lost"] } },
    };
  }
  if (pipeline === "interested") {
    return {
      status: { in: ["Interested", "Contacted", "Follow-up Needed"] },
    };
  }
  if (pipeline === "qualified") {
    return { status: "Qualified" };
  }
  return { status: { in: ["Converted", "Lost"] } };
}

function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D+/g, "");
}

@Injectable()
export class LeadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: AccessScopeService,
    private readonly sequences: ReferenceSequenceService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async list(actor: AuthenticatedUser, query: ListLeadsQueryDto) {
    const scopeWhere = (await this.scope.buildRecordWhere(
      actor,
      "leads",
      "view",
    )) as Prisma.LeadWhereInput;

    const conditions: Prisma.LeadWhereInput[] = [
      { organizationId: actor.organizationId, archivedAt: null },
      scopeWhere,
    ];
    if (query.status) conditions.push({ status: query.status });
    if (query.source) conditions.push({ source: query.source });
    if (query.intendedDestination) {
      conditions.push({ intendedDestination: query.intendedDestination });
    }
    if (query.assignedEmployeeId) {
      conditions.push({ assignedEmployeeId: query.assignedEmployeeId });
    }
    if (query.pipeline) {
      conditions.push(buildPipelineCondition(query.pipeline));
    }

    const search = query.search?.trim();
    if (search) {
      conditions.push({
        OR: [
          { reference: { contains: search } },
          { fullName: { contains: search } },
          { email: { contains: search } },
          { phone: { contains: search } },
          { city: { contains: search } },
          { preferredSubject: { contains: search } },
          { intendedDestination: { contains: search } },
        ],
      });
    }

    const where: Prisma.LeadWhereInput = { AND: conditions };

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const sortBy = query.sortBy ?? "createdAt";
    const sortOrder = query.sortOrder ?? "desc";

    const [total, data] = await this.prisma.$transaction([
      this.prisma.lead.count({ where }),
      this.prisma.lead.findMany({
        where,
        select: leadSelect,
        orderBy: [{ [sortBy]: sortOrder }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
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

  async getSummary(actor: AuthenticatedUser) {
    const scopeWhere = (await this.scope.buildRecordWhere(
      actor,
      "leads",
      "view",
    )) as Prisma.LeadWhereInput;
    const baseWhere: Prisma.LeadWhereInput = {
      organizationId: actor.organizationId,
      archivedAt: null,
      ...scopeWhere,
    };

    const [total, uncontacted, followUpDue, interested, qualified, closed] =
      await Promise.all([
        this.prisma.lead.count({ where: baseWhere }),
        this.prisma.lead.count({
          where: { AND: [baseWhere, buildPipelineCondition("uncontacted")] },
        }),
        this.prisma.lead.count({
          where: { AND: [baseWhere, buildPipelineCondition("followUpDue")] },
        }),
        this.prisma.lead.count({
          where: { AND: [baseWhere, buildPipelineCondition("interested")] },
        }),
        this.prisma.lead.count({
          where: { AND: [baseWhere, buildPipelineCondition("qualified")] },
        }),
        this.prisma.lead.count({
          where: { AND: [baseWhere, buildPipelineCondition("closed")] },
        }),
      ]);

    return { total, uncontacted, followUpDue, interested, qualified, closed };
  }

  async findDuplicates(
    actor: AuthenticatedUser,
    query: FindLeadDuplicatesQueryDto,
  ) {
    const email = query.email?.trim().toLowerCase() || "";
    const phoneRaw = query.phone?.trim() || "";
    const phoneDigits = normalizePhoneDigits(phoneRaw);
    const phoneSuffix = phoneDigits.length >= 7 ? phoneDigits.slice(-7) : "";

    if (!email && !phoneSuffix) {
      return { leads: [], students: [] };
    }

    const orFilters: Array<Record<string, unknown>> = [];
    if (email && email.includes("@")) {
      orFilters.push({ email });
    }
    if (phoneSuffix) {
      orFilters.push({ phone: { contains: phoneSuffix } });
    }
    if (orFilters.length === 0) {
      return { leads: [], students: [] };
    }

    const [leadCandidates, studentCandidates] = await Promise.all([
      this.prisma.lead.findMany({
        where: {
          organizationId: actor.organizationId,
          archivedAt: null,
          ...(query.excludeId ? { id: { not: query.excludeId } } : {}),
          OR: orFilters as Prisma.LeadWhereInput[],
        },
        select: {
          id: true,
          reference: true,
          fullName: true,
          email: true,
          phone: true,
          status: true,
        },
        take: 10,
      }),
      this.prisma.student.findMany({
        where: {
          organizationId: actor.organizationId,
          archivedAt: null,
          OR: orFilters as Prisma.StudentWhereInput[],
        },
        select: {
          id: true,
          reference: true,
          fullName: true,
          email: true,
          phone: true,
          status: true,
        },
        take: 10,
      }),
    ]);

    const matchesContact = (item: { email: string; phone: string }) => {
      if (email && item.email.toLowerCase() === email) return true;
      if (phoneDigits.length >= 7) {
        const candidateDigits = normalizePhoneDigits(item.phone);
        if (
          candidateDigits === phoneDigits ||
          (candidateDigits.length >= 7 &&
            candidateDigits.slice(-7) === phoneSuffix)
        ) {
          return true;
        }
      }
      return false;
    };

    return {
      leads: leadCandidates.filter(matchesContact).slice(0, 5),
      students: studentCandidates.filter(matchesContact).slice(0, 5),
    };
  }

  async bulkUpdate(actor: AuthenticatedUser, dto: BulkUpdateLeadsDto) {
    if (dto.status === undefined && dto.assignedEmployeeId === undefined) {
      throw new BadRequestException(
        "Provide a status and/or assigned employee for bulk update.",
      );
    }

    const uniqueIds = Array.from(new Set(dto.leadIds));
    const scopeWhere = (await this.scope.buildRecordWhere(
      actor,
      "leads",
      "update",
    )) as Prisma.LeadWhereInput;

    if (dto.assignedEmployeeId) {
      await this.assertValidAssignee(actor, dto.assignedEmployeeId);
    }

    const updateData: Prisma.LeadUncheckedUpdateInput = {};
    if (dto.status !== undefined) {
      const nextStatus = dto.status.trim();
      if (nextStatus === "Converted") {
        throw new BadRequestException(
          "Use the Convert action to convert enquiries into students.",
        );
      }
      updateData.status = nextStatus;
    }
    if (dto.assignedEmployeeId !== undefined) {
      updateData.assignedEmployeeId = dto.assignedEmployeeId;
    }

    const result = await this.prisma.$transaction(async (transaction) => {
      const targets = await transaction.lead.findMany({
        where: {
          organizationId: actor.organizationId,
          archivedAt: null,
          id: { in: uniqueIds },
          ...scopeWhere,
        },
        select: {
          id: true,
          reference: true,
          convertedStudentId: true,
          assignedEmployeeId: true,
        },
      });

      const eligible = targets.filter((lead) => !lead.convertedStudentId);
      const skippedCount = uniqueIds.length - eligible.length;

      if (eligible.length > 0) {
        const eligibleIds = eligible.map((lead) => lead.id);
        await transaction.lead.updateMany({
          where: {
            organizationId: actor.organizationId,
            id: { in: eligibleIds },
          },
          data: updateData,
        });

        await transaction.auditLog.create({
          data: {
            organizationId: actor.organizationId,
            actorUserId: actor.id,
            action: "lead.bulk_updated",
            entityType: "Lead",
            entityId: eligibleIds[0],
            metadata: {
              updatedCount: eligibleIds.length,
              skippedCount,
              fields: Object.keys(updateData),
              ...(dto.status ? { status: dto.status.trim() } : {}),
            } satisfies Prisma.InputJsonObject,
          },
        });
      }

      return {
        updatedCount: eligible.length,
        skippedCount,
        reassignedCount:
          dto.assignedEmployeeId && dto.assignedEmployeeId !== actor.id
            ? eligible.filter(
                (lead) => lead.assignedEmployeeId !== dto.assignedEmployeeId,
              ).length
            : 0,
      };
    });

    if (
      dto.assignedEmployeeId &&
      dto.assignedEmployeeId !== actor.id &&
      result.reassignedCount > 0
    ) {
      await this.notifications?.notifySafe({
        organizationId: actor.organizationId,
        userId: dto.assignedEmployeeId,
        title: "Enquiries assigned",
        message: `${result.reassignedCount} enquir${result.reassignedCount === 1 ? "y has" : "ies have"} been assigned to you.`,
        entityType: "Lead",
        preferenceKey: "newLeadAssignments",
      });
    }

    return {
      updatedCount: result.updatedCount,
      skippedCount: result.skippedCount,
    };
  }

  async findOne(actor: AuthenticatedUser, leadId: string) {
    const scopeWhere = (await this.scope.buildRecordWhere(
      actor,
      "leads",
      "view",
    )) as Prisma.LeadWhereInput;

    const lead = await this.prisma.lead.findFirst({
      where: {
        id: leadId,
        organizationId: actor.organizationId,
        archivedAt: null,
        ...scopeWhere,
      },
      select: leadSelect,
    });
    if (!lead) {
      throw new NotFoundException("Enquiry not found");
    }
    return lead;
  }

  async create(actor: AuthenticatedUser, dto: CreateLeadDto) {
    const assigneeId = dto.assignedEmployeeId ?? actor.id;
    await this.assertValidAssignee(actor, assigneeId);

    const followUpDate = toDate(dto.followUpDate);

    const result = await this.prisma.$transaction(async (transaction) => {
      const reference = await this.sequences.next(
        transaction,
        actor.organizationId,
        "lead",
      );

      const created = await transaction.lead.create({
        data: {
          organizationId: actor.organizationId,
          reference,
          fullName: dto.fullName.trim(),
          phone: dto.phone.trim(),
          email: dto.email.trim().toLowerCase(),
          city: dto.city.trim(),
          intendedDestination: dto.intendedDestination.trim(),
          intendedDegree: dto.intendedDegree.trim(),
          preferredSubject: dto.preferredSubject.trim(),
          currentEducation: dto.currentEducation.trim(),
          academicScore: dto.academicScore.trim(),
          englishProficiency: dto.englishProficiency?.trim() || null,
          source: dto.source.trim(),
          status: dto.status?.trim() || "New",
          assignedEmployeeId: assigneeId,
          createdByUserId: actor.id,
          followUpDate,
          notes: dto.notes?.trim() || null,
        },
        select: { id: true, fullName: true, reference: true },
      });

      if (followUpDate) {
        const task = await this.syncFollowUpTask(transaction, actor, {
          leadId: created.id,
          leadRef: created.reference,
          leadName: created.fullName,
          assignedEmployeeId: assigneeId,
          followUpDate,
          existingTaskId: null,
          note: dto.notes?.trim() || "Scheduled enquiry follow-up",
        });
        await transaction.lead.update({
          where: { id_organizationId: { id: created.id, organizationId: actor.organizationId } },
          data: { followUpTaskId: task.id },
        });
      }

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "lead.created",
          entityType: "Lead",
          entityId: created.id,
          metadata: { reference: created.reference } satisfies Prisma.InputJsonObject,
        },
      });

      return transaction.lead.findFirstOrThrow({
        where: { id: created.id, organizationId: actor.organizationId },
        select: leadSelect,
      });
    });

    if (assigneeId && assigneeId !== actor.id) {
      await this.notifications?.notifySafe({
        organizationId: actor.organizationId,
        userId: assigneeId,
        title: "New enquiry assigned",
        message: `Enquiry ${result.reference} has been assigned to you.`,
        entityType: "Lead",
        entityId: result.id,
        preferenceKey: "newLeadAssignments",
        dedupeMatchMessage: true,
      });
    }

    return result;
  }

  async update(actor: AuthenticatedUser, leadId: string, dto: UpdateLeadDto) {
    const scopeWhere = (await this.scope.buildRecordWhere(
      actor,
      "leads",
      "update",
    )) as Prisma.LeadWhereInput;

    const existing = await this.prisma.lead.findFirst({
      where: {
        id: leadId,
        organizationId: actor.organizationId,
        archivedAt: null,
        ...scopeWhere,
      },
      select: {
        id: true,
        reference: true,
        fullName: true,
        assignedEmployeeId: true,
        followUpTaskId: true,
        convertedStudentId: true,
      },
    });
    if (!existing) {
      throw new NotFoundException("Enquiry not found");
    }

    if (dto.assignedEmployeeId !== undefined && dto.assignedEmployeeId !== null) {
      await this.assertValidAssignee(actor, dto.assignedEmployeeId);
    }

    const nextFollowUpDate =
      dto.followUpDate === undefined ? undefined : toDate(dto.followUpDate);

    const result = await this.prisma.$transaction(async (transaction) => {
      const nextAssignee =
        dto.assignedEmployeeId === undefined
          ? existing.assignedEmployeeId
          : dto.assignedEmployeeId;

      const updated = await transaction.lead.update({
        where: { id_organizationId: { id: existing.id, organizationId: actor.organizationId } },
        data: {
          ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
          ...(dto.email !== undefined ? { email: dto.email.trim().toLowerCase() } : {}),
          ...(dto.city !== undefined ? { city: dto.city.trim() } : {}),
          ...(dto.intendedDestination !== undefined
            ? { intendedDestination: dto.intendedDestination.trim() }
            : {}),
          ...(dto.intendedDegree !== undefined
            ? { intendedDegree: dto.intendedDegree.trim() }
            : {}),
          ...(dto.preferredSubject !== undefined
            ? { preferredSubject: dto.preferredSubject.trim() }
            : {}),
          ...(dto.currentEducation !== undefined
            ? { currentEducation: dto.currentEducation.trim() }
            : {}),
          ...(dto.academicScore !== undefined
            ? { academicScore: dto.academicScore.trim() }
            : {}),
          ...(dto.englishProficiency !== undefined
            ? { englishProficiency: dto.englishProficiency?.trim() || null }
            : {}),
          ...(dto.source !== undefined ? { source: dto.source.trim() } : {}),
          ...(dto.status !== undefined ? { status: dto.status.trim() } : {}),
          ...(dto.assignedEmployeeId !== undefined
            ? { assignedEmployeeId: dto.assignedEmployeeId }
            : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
          ...(nextFollowUpDate !== undefined ? { followUpDate: nextFollowUpDate } : {}),
        },
        select: { id: true, fullName: true },
      });

      if (nextFollowUpDate instanceof Date) {
        const synced = await this.syncFollowUpTask(transaction, actor, {
          leadId: existing.id,
          leadRef: existing.reference,
          leadName: updated.fullName,
          assignedEmployeeId: nextAssignee,
          followUpDate: nextFollowUpDate,
          existingTaskId: existing.followUpTaskId,
          note: dto.notes?.trim() || "Updated enquiry follow-up date",
        });
        await transaction.lead.update({
          where: { id_organizationId: { id: existing.id, organizationId: actor.organizationId } },
          data: { followUpTaskId: synced.id },
        });
      } else if (nextFollowUpDate === null && existing.followUpTaskId) {
        const linkedTask = await transaction.task.findFirst({
          where: {
            id: existing.followUpTaskId,
            organizationId: actor.organizationId,
          },
          select: { id: true, status: true },
        });
        if (
          linkedTask &&
          (linkedTask.status === TaskStatus.PENDING ||
            linkedTask.status === TaskStatus.IN_PROGRESS)
        ) {
          await transaction.task.update({
            where: {
              id_organizationId: {
                id: linkedTask.id,
                organizationId: actor.organizationId,
              },
            },
            data: {
              status: TaskStatus.CANCELLED,
            },
          });
          await transaction.taskStatusHistory.create({
            data: {
              organizationId: actor.organizationId,
              taskId: linkedTask.id,
              status: TaskStatus.CANCELLED,
              changedById: actor.id,
              note: "Cancelled because enquiry follow-up date was cleared",
            },
          });
        }
        await transaction.lead.update({
          where: { id_organizationId: { id: existing.id, organizationId: actor.organizationId } },
          data: { followUpTaskId: null },
        });
      }

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "lead.updated",
          entityType: "Lead",
          entityId: existing.id,
          metadata: {
            reference: existing.reference,
            updatedFields: Object.keys(dto),
          } satisfies Prisma.InputJsonObject,
        },
      });

      return transaction.lead.findFirstOrThrow({
        where: { id: existing.id, organizationId: actor.organizationId },
        select: leadSelect,
      });
    });

    if (
      dto.assignedEmployeeId &&
      dto.assignedEmployeeId !== existing.assignedEmployeeId &&
      dto.assignedEmployeeId !== actor.id
    ) {
      await this.notifications?.notifySafe({
        organizationId: actor.organizationId,
        userId: dto.assignedEmployeeId,
        title: "New enquiry assigned",
        message: `Enquiry ${existing.reference} has been assigned to you.`,
        entityType: "Lead",
        entityId: existing.id,
        preferenceKey: "newLeadAssignments",
        dedupeMatchMessage: true,
      });
    }

    return result;
  }

  async addFollowUp(
    actor: AuthenticatedUser,
    leadId: string,
    dto: CreateLeadFollowUpDto,
  ) {
    const scopeWhere = (await this.scope.buildRecordWhere(
      actor,
      "leads",
      "update",
    )) as Prisma.LeadWhereInput;

    const existing = await this.prisma.lead.findFirst({
      where: {
        id: leadId,
        organizationId: actor.organizationId,
        archivedAt: null,
        ...scopeWhere,
      },
      select: {
        id: true,
        reference: true,
        fullName: true,
        assignedEmployeeId: true,
        followUpTaskId: true,
      },
    });
    if (!existing) {
      throw new NotFoundException("Enquiry not found");
    }

    const followUpDate = toDate(dto.followUpDate);

    return this.prisma.$transaction(async (transaction) => {
      await transaction.leadContact.create({
        data: {
          organizationId: actor.organizationId,
          leadId: existing.id,
          authorUserId: actor.id,
          note: dto.note.trim(),
          followUpDate,
        },
      });

      let followUpTaskId = existing.followUpTaskId;
      if (followUpDate) {
        const synced = await this.syncFollowUpTask(transaction, actor, {
          leadId: existing.id,
          leadRef: existing.reference,
          leadName: existing.fullName,
          assignedEmployeeId: existing.assignedEmployeeId ?? actor.id,
          followUpDate,
          existingTaskId: existing.followUpTaskId,
          note: dto.note.trim(),
        });
        followUpTaskId = synced.id;
      }

      await transaction.lead.update({
        where: { id_organizationId: { id: existing.id, organizationId: actor.organizationId } },
        data: {
          ...(followUpDate ? { followUpDate, followUpTaskId } : {}),
          ...(dto.status ? { status: dto.status.trim() } : {}),
        },
      });

      await transaction.followUp.create({
        data: {
          organizationId: actor.organizationId,
          leadId: existing.id,
          taskId: followUpTaskId,
          authorUserId: actor.id,
          notes: dto.note.trim(),
          nextFollowUpAt: followUpDate,
        },
      });

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "lead.follow_up_logged",
          entityType: "Lead",
          entityId: existing.id,
          metadata: { reference: existing.reference } satisfies Prisma.InputJsonObject,
        },
      });

      return transaction.lead.findFirstOrThrow({
        where: { id: existing.id, organizationId: actor.organizationId },
        select: leadSelect,
      });
    });
  }

  /**
   * Converts an enquiry into a Student record strictly ONCE inside a locked transaction.
   */
  async convertToStudent(
    actor: AuthenticatedUser,
    leadId: string,
    dto: ConvertLeadDto,
  ) {
    const scopeWhere = (await this.scope.buildRecordWhere(
      actor,
      "leads",
      "update",
    )) as Prisma.LeadWhereInput;

    const existing = await this.prisma.lead.findFirst({
      where: {
        id: leadId,
        organizationId: actor.organizationId,
        archivedAt: null,
        ...scopeWhere,
      },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException("Enquiry not found");
    }

    return this.prisma.$transaction(async (transaction) => {
      // Lock the lead row so concurrent conversions cannot produce duplicate students.
      const locked = await transaction.$queryRaw<
        { id: string; convertedStudentId: string | null }[]
      >`
        SELECT id, convertedStudentId
        FROM \`Lead\`
        WHERE id = ${leadId} AND organizationId = ${actor.organizationId} AND archivedAt IS NULL
        FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new NotFoundException("Enquiry not found");
      }
      if (locked[0].convertedStudentId) {
        throw new ConflictException(
          "This enquiry has already been converted to a student.",
        );
      }

      const lead = await transaction.lead.findFirstOrThrow({
        where: { id: leadId, organizationId: actor.organizationId },
      });

      const studentReference = await this.sequences.next(
        transaction,
        actor.organizationId,
        "student",
      );

      const dateOfBirth = toDate(dto.dateOfBirth);
      if (!dateOfBirth) {
        throw new BadRequestException("A valid date of birth (YYYY-MM-DD) is required.");
      }

      const student = await transaction.student.create({
        data: {
          organizationId: actor.organizationId,
          reference: studentReference,
          fullName: lead.fullName,
          email: lead.email,
          phone: lead.phone,
          dateOfBirth,
          city: lead.city,
          educationLevel: dto.educationLevel?.trim() || lead.currentEducation,
          previousQualification:
            dto.previousQualification?.trim() || lead.currentEducation,
          academicScore: lead.academicScore,
          intendedDestination: lead.intendedDestination,
          intendedDegree: lead.intendedDegree,
          preferredSubject: lead.preferredSubject,
          assignedEmployeeId: lead.assignedEmployeeId ?? actor.id,
          createdByUserId: actor.id,
          sourceLeadId: lead.id,
          status: StudentStatus.NEW_ENQUIRY,
          notes: lead.notes,
        },
        select: { id: true, reference: true, fullName: true },
      });

      await transaction.lead.update({
        where: { id_organizationId: { id: lead.id, organizationId: actor.organizationId } },
        data: {
          status: "Converted",
          convertedStudentId: student.id,
          convertedAt: new Date(),
          convertedByUserId: actor.id,
        },
      });

      // Preserve full enquiry-to-student relationship across all linked tasks and follow-ups.
      await transaction.task.updateMany({
        where: {
          organizationId: actor.organizationId,
          leadId: lead.id,
          studentId: null,
        },
        data: {
          studentId: student.id,
        },
      });

      await transaction.followUp.updateMany({
        where: {
          organizationId: actor.organizationId,
          leadId: lead.id,
          studentId: null,
        },
        data: {
          studentId: student.id,
        },
      });

      if (lead.followUpTaskId) {
        await transaction.task.updateMany({
          where: {
            id: lead.followUpTaskId,
            organizationId: actor.organizationId,
            status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS] },
          },
          data: {
            status: TaskStatus.COMPLETED,
            completedAt: new Date(),
            studentId: student.id,
          },
        });
      }

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "lead.converted",
          entityType: "Lead",
          entityId: lead.id,
          metadata: {
            leadReference: lead.reference,
            studentId: student.id,
            studentReference: student.reference,
          } satisfies Prisma.InputJsonObject,
        },
      });

      const updatedLead = await transaction.lead.findFirstOrThrow({
        where: { id: lead.id, organizationId: actor.organizationId },
        select: leadSelect,
      });

      return { lead: updatedLead, student };
    });
  }

  private async syncFollowUpTask(
    transaction: Prisma.TransactionClient,
    actor: AuthenticatedUser,
    input: {
      leadId: string;
      leadRef: string;
      leadName: string;
      assignedEmployeeId: string | null;
      followUpDate: Date;
      existingTaskId: string | null;
      note: string;
    },
  ) {
    if (input.existingTaskId) {
      const existing = await transaction.task.findFirst({
        where: { id: input.existingTaskId, organizationId: actor.organizationId },
        select: { id: true, status: true },
      });
      if (existing && existing.status !== TaskStatus.CANCELLED) {
        return transaction.task.update({
          where: { id_organizationId: { id: existing.id, organizationId: actor.organizationId } },
          data: {
            dueAt: input.followUpDate,
            assignedEmployeeId: input.assignedEmployeeId,
            status: TaskStatus.PENDING,
            completedAt: null,
            notes: input.note,
          },
          select: { id: true },
        });
      }
    }

    const created = await transaction.task.create({
      data: {
        organizationId: actor.organizationId,
        title: `Follow up: ${input.leadName} (${input.leadRef})`,
        description: input.note,
        category: "Lead Follow-up",
        priority: TaskPriority.MEDIUM,
        status: TaskStatus.PENDING,
        dueAt: input.followUpDate,
        leadId: input.leadId,
        assignedEmployeeId: input.assignedEmployeeId,
        createdByUserId: actor.id,
        notes: input.note,
      },
      select: { id: true },
    });

    await transaction.taskStatusHistory.create({
      data: {
        organizationId: actor.organizationId,
        taskId: created.id,
        status: TaskStatus.PENDING,
        changedById: actor.id,
        note: "Automatically synced from enquiry follow-up date",
      },
    });

    return created;
  }

  private async assertValidAssignee(actor: AuthenticatedUser, employeeId: string) {
    const employee = await this.prisma.user.findFirst({
      where: {
        id: employeeId,
        organizationId: actor.organizationId,
        status: UserStatus.ACTIVE,
        deactivatedAt: null,
      },
      select: { id: true },
    });
    if (!employee) {
      throw new BadRequestException(
        "Assigned employee must be an active member of this organization.",
      );
    }
    await this.scope.assertCanAssignTo(actor, employeeId, "leads.assign");
  }
}
