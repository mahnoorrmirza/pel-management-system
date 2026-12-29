import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { Prisma, StudentStatus, UserStatus } from "../generated/prisma/client";
import { AccessScopeService } from "../auth/access-scope.service";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { isMissingDocumentArchiveColumnError } from "../common/prisma-schema-compat";
import { ReferenceSequenceService } from "../common/reference-sequence.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { CreateStudentDto } from "./dto/create-student.dto";
import { ListStudentsQueryDto } from "./dto/list-students-query.dto";
import { StudentAcademicRecordDto } from "./dto/student-academic-record.dto";
import { UpdateStudentDto } from "./dto/update-student.dto";
import { STUDENT_STATUS_LABELS } from "./student-status";

const studentSelect = {
  id: true,
  organizationId: true,
  reference: true,
  fullName: true,
  email: true,
  phone: true,
  dateOfBirth: true,
  city: true,
  educationLevel: true,
  previousQualification: true,
  academicScore: true,
  intendedDestination: true,
  intendedDegree: true,
  preferredSubject: true,
  assignedEmployeeId: true,
  createdByUserId: true,
  sourceLeadId: true,
  assignedEmployee: {
    select: { id: true, firstName: true, lastName: true, email: true },
  },
  status: true,
  notes: true,
  customFields: true,
  createdAt: true,
  updatedAt: true,
  academicHistory: {
    select: {
      id: true,
      qualification: true,
      institution: true,
      fieldOfStudy: true,
      result: true,
      completedAt: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: [{ completedAt: "desc" }, { createdAt: "desc" }],
  },
} satisfies Prisma.StudentSelect;

const studentDetailSelect = {
  ...studentSelect,
  applications: {
    where: { archivedAt: null },
    select: {
      id: true,
      reference: true,
      country: true,
      university: true,
      program: true,
      intake: true,
      status: true,
      visaStatus: true,
      submissionDate: true,
      updatedAt: true,
    },
    orderBy: [{ createdAt: "desc" }],
  },
  documents: {
    where: { archivedAt: null },
    select: {
      id: true,
      category: true,
      originalName: true,
      mimeType: true,
      sizeBytes: true,
      status: true,
      applicationId: true,
      createdAt: true,
    },
    orderBy: [{ createdAt: "desc" }],
  },
  tasks: {
    where: { archivedAt: null },
    select: {
      id: true,
      title: true,
      category: true,
      priority: true,
      status: true,
      dueAt: true,
    },
    orderBy: [{ dueAt: "asc" }],
  },
} satisfies Prisma.StudentSelect;

const studentDetailSelectWithoutDocArchive = {
  ...studentDetailSelect,
  documents: {
    select: {
      id: true,
      category: true,
      originalName: true,
      mimeType: true,
      sizeBytes: true,
      status: true,
      applicationId: true,
      createdAt: true,
    },
    orderBy: [{ createdAt: "desc" }],
  },
} satisfies Prisma.StudentSelect;

function toDatabaseDate(value: string | null | undefined): Date | null {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

function toStudentResponse<T extends { status: StudentStatus }>(student: T) {
  return { ...student, status: STUDENT_STATUS_LABELS[student.status] };
}

function toAcademicRecordData(
  organizationId: string,
  studentId: string,
  record: StudentAcademicRecordDto,
): Prisma.StudentAcademicRecordCreateManyInput {
  return {
    organizationId,
    studentId,
    qualification: record.qualification,
    institution: record.institution || null,
    fieldOfStudy: record.fieldOfStudy || null,
    result: record.result,
    completedAt: toDatabaseDate(record.completedAt),
  };
}

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: AccessScopeService,
    private readonly sequences: ReferenceSequenceService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async list(
    actorOrOrganizationId: AuthenticatedUser | string,
    query: ListStudentsQueryDto,
  ) {
    const organizationId =
      typeof actorOrOrganizationId === "string"
        ? actorOrOrganizationId
        : actorOrOrganizationId.organizationId;
    const scopeWhere =
      typeof actorOrOrganizationId === "string"
        ? {}
        : ((await this.scope.buildRecordWhere(
            actorOrOrganizationId,
            "students",
            "view",
          )) as Prisma.StudentWhereInput);

    const conditions: Prisma.StudentWhereInput[] = [
      { organizationId, archivedAt: null },
      scopeWhere,
    ];
    if (query.status) conditions.push({ status: query.status });
    if (query.intendedDestination) {
      conditions.push({ intendedDestination: query.intendedDestination });
    }
    if (query.educationLevel) {
      conditions.push({ educationLevel: query.educationLevel });
    }
    if (query.assignedEmployeeId) {
      conditions.push({ assignedEmployeeId: query.assignedEmployeeId });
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
          { educationLevel: { contains: search } },
          { previousQualification: { contains: search } },
          { academicScore: { contains: search } },
          { intendedDestination: { contains: search } },
          { intendedDegree: { contains: search } },
          { preferredSubject: { contains: search } },
          {
            academicHistory: {
              some: {
                OR: [
                  { qualification: { contains: search } },
                  { institution: { contains: search } },
                  { fieldOfStudy: { contains: search } },
                ],
              },
            },
          },
        ],
      });
    }

    const where: Prisma.StudentWhereInput = { AND: conditions };

    const orderBy =
      query.sortBy === "fullName"
        ? [{ fullName: query.sortOrder }, { id: "asc" as const }]
        : [{ createdAt: query.sortOrder }, { id: "asc" as const }];
    const skip = (query.page - 1) * query.pageSize;

    const [total, records] = await Promise.all([
      this.prisma.student.count({ where }),
      this.prisma.student.findMany({
        where,
        select: studentSelect,
        orderBy,
        skip,
        take: query.pageSize,
      }),
    ]);

    return {
      data: records.map(toStudentResponse),
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }

  async findOne(
    actorOrOrganizationId: AuthenticatedUser | string,
    studentId: string,
  ) {
    const organizationId =
      typeof actorOrOrganizationId === "string"
        ? actorOrOrganizationId
        : actorOrOrganizationId.organizationId;
    const scopeWhere =
      typeof actorOrOrganizationId === "string"
        ? {}
        : ((await this.scope.buildRecordWhere(
            actorOrOrganizationId,
            "students",
            "view",
          )) as Prisma.StudentWhereInput);

    const baseWhere: Prisma.StudentWhereInput = {
      id: studentId,
      organizationId,
      archivedAt: null,
      ...scopeWhere,
    };

    let student;
    try {
      student = await this.prisma.student.findFirst({
        where: baseWhere,
        select: studentDetailSelect,
      });
    } catch (error) {
      if (!isMissingDocumentArchiveColumnError(error)) {
        throw error;
      }
      student = await this.prisma.student.findFirst({
        where: baseWhere,
        select: studentDetailSelectWithoutDocArchive,
      });
    }

    if (!student) {
      throw new NotFoundException("Student not found");
    }

    const journeyFilters: Prisma.AuditLogWhereInput[] = [
      { entityType: "Student", entityId: student.id },
    ];
    if (student.sourceLeadId) {
      journeyFilters.push({
        entityType: "Lead",
        entityId: student.sourceLeadId,
      });
    }

    const appIds = new Set(student.applications.map((app) => app.id));
    const docIds = new Set(student.documents.map((doc) => doc.id));
    const taskIds = new Set(student.tasks.map((task) => task.id));
    const followUpIds = new Set<string>();

    // Collect full journey IDs (including tasks/follow-ups linked via applications or originating enquiry,
    // and archived records so Trash/restore history stays visible in Activity).
    const safeFindMany = async (
      fn: (() => Promise<Array<{ id: string }>>) | undefined,
    ): Promise<Array<{ id: string }>> => {
      if (!fn) return [];
      try {
        return await fn();
      } catch (error) {
        if (isMissingDocumentArchiveColumnError(error)) return [];
        throw error;
      }
    };

    const [allApps, allDocs] = await Promise.all([
      safeFindMany(() =>
        this.prisma.application.findMany({
          where: { organizationId, studentId: student.id },
          select: { id: true },
        }),
      ),
      safeFindMany(() =>
        this.prisma.document.findMany({
          where: { organizationId, studentId: student.id },
          select: { id: true },
        }),
      ),
    ]);
    for (const app of allApps) appIds.add(app.id);
    for (const doc of allDocs) docIds.add(doc.id);

    const appIdList = Array.from(appIds);
    const taskOrConditions: Prisma.TaskWhereInput[] = [{ studentId: student.id }];
    if (student.sourceLeadId) {
      taskOrConditions.push({ leadId: student.sourceLeadId });
    }
    if (appIdList.length > 0) {
      taskOrConditions.push({ applicationId: { in: appIdList } });
    }

    const followUpOrConditions: Prisma.FollowUpWhereInput[] = [
      { studentId: student.id },
    ];
    if (student.sourceLeadId) {
      followUpOrConditions.push({ leadId: student.sourceLeadId });
    }

    const [allTasks, allFollowUps] = await Promise.all([
      safeFindMany(() =>
        this.prisma.task.findMany({
          where: { organizationId, OR: taskOrConditions },
          select: { id: true },
        }),
      ),
      safeFindMany(() =>
        this.prisma.followUp.findMany({
          where: { organizationId, OR: followUpOrConditions },
          select: { id: true },
        }),
      ),
    ]);
    for (const task of allTasks) taskIds.add(task.id);
    for (const followUp of allFollowUps) followUpIds.add(followUp.id);

    if (appIdList.length > 0) {
      journeyFilters.push({
        entityType: "Application",
        entityId: { in: appIdList },
      });
    }
    const docIdList = Array.from(docIds);
    if (docIdList.length > 0) {
      journeyFilters.push({
        entityType: "Document",
        entityId: { in: docIdList },
      });
    }
    const taskIdList = Array.from(taskIds);
    if (taskIdList.length > 0) {
      journeyFilters.push({
        entityType: "Task",
        entityId: { in: taskIdList },
      });
    }
    const followUpIdList = Array.from(followUpIds);
    if (followUpIdList.length > 0) {
      journeyFilters.push({
        entityType: "FollowUp",
        entityId: { in: followUpIdList },
      });
    }

    const activity = await this.prisma.auditLog.findMany({
      where: {
        organizationId,
        OR: journeyFilters,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        metadata: true,
        createdAt: true,
        actor: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    return { ...toStudentResponse(student), activity };
  }

  async create(actor: AuthenticatedUser, dto: CreateStudentDto) {
    if (
      !this.scope.isAdministrator(actor) &&
      !actor.permissions.includes("students.create")
    ) {
      throw new ForbiddenException(
        "You do not have permission to create student records",
      );
    }

    const sanitizedCustomFields = await this.sanitizeCustomFields(
      actor.organizationId,
      dto.customFields,
      true,
    );

    const manualReference = dto.reference?.trim() || "";
    const viewScope = this.scope.resolveScope(actor, "students", "view");
    const effectiveAssigneeId =
      dto.assignedEmployeeId === undefined
        ? viewScope === "assigned"
          ? actor.id
          : null
        : dto.assignedEmployeeId;

    try {
      const result = await this.prisma.$transaction(async (transaction) => {
        if (dto.assignedEmployeeId) {
          await this.assertAssigneeAvailable(
            transaction,
            actor,
            dto.assignedEmployeeId,
          );
        }

        let reference: string;
        if (manualReference) {
          const existingRef = await transaction.student.findFirst({
            where: {
              organizationId: actor.organizationId,
              reference: manualReference,
            },
            select: { id: true },
          });
          if (existingRef) {
            throw new ConflictException(
              `Student ID "${manualReference}" is already in use in this organization.`,
            );
          }
          reference = manualReference;
        } else {
          reference = await this.sequences.next(
            transaction,
            actor.organizationId,
            "student",
          );
        }
        const created = await transaction.student.create({
          data: {
            organizationId: actor.organizationId,
            reference,
            fullName: dto.fullName,
            email: dto.email,
            phone: dto.phone,
            dateOfBirth: toDatabaseDate(dto.dateOfBirth)!,
            city: dto.city,
            educationLevel: dto.educationLevel,
            previousQualification: dto.previousQualification,
            academicScore: dto.academicScore,
            intendedDestination: dto.intendedDestination,
            intendedDegree: dto.intendedDegree,
            preferredSubject: dto.preferredSubject,
            assignedEmployeeId: effectiveAssigneeId,
            createdByUserId: actor.id,
            status: StudentStatus.NEW_ENQUIRY,
            notes: dto.notes || null,
            ...(sanitizedCustomFields !== undefined
              ? {
                  customFields:
                    sanitizedCustomFields === null
                      ? Prisma.JsonNull
                      : (sanitizedCustomFields as Prisma.InputJsonValue),
                }
              : {}),
          },
          select: { id: true },
        });

        if (dto.academicHistory?.length) {
          await transaction.studentAcademicRecord.createMany({
            data: dto.academicHistory.map((record) =>
              toAcademicRecordData(actor.organizationId, created.id, record),
            ),
          });
        }

        await transaction.auditLog.create({
          data: {
            organizationId: actor.organizationId,
            actorUserId: actor.id,
            action: "student.created",
            entityType: "Student",
            entityId: created.id,
            metadata: {
              reference,
              academicRecordsCreated: dto.academicHistory?.length ?? 0,
            } satisfies Prisma.InputJsonObject,
          },
        });

        const student = await transaction.student.findFirstOrThrow({
          where: { id: created.id, organizationId: actor.organizationId },
          select: studentSelect,
        });
        return toStudentResponse(student);
      });

      if (effectiveAssigneeId && effectiveAssigneeId !== actor.id) {
        await this.notifications?.notifySafe({
          organizationId: actor.organizationId,
          userId: effectiveAssigneeId,
          title: "New student assigned",
          message: `Student ${result.reference} has been assigned to you.`,
          entityType: "Student",
          entityId: result.id,
          preferenceKey: "newStudentAssignments",
          dedupeMatchMessage: true,
        });
      }

      return result;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException(
          "A student reference number already exists in this organization",
        );
      }
      throw error;
    }
  }

  async update(
    actor: AuthenticatedUser,
    studentId: string,
    dto: UpdateStudentDto,
  ) {
    const scopeWhere = (await this.scope.buildRecordWhere(
      actor,
      "students",
      "update",
    )) as Prisma.StudentWhereInput;

    const { academicHistory, customFields, ...profile } = dto;
    const data: Prisma.StudentUncheckedUpdateInput = {};

    if (profile.reference !== undefined) {
      const trimmedRef = profile.reference.trim();
      if (trimmedRef) {
        data.reference = trimmedRef;
      }
    }
    if (profile.fullName !== undefined) data.fullName = profile.fullName;
    if (profile.email !== undefined) data.email = profile.email;
    if (profile.phone !== undefined) data.phone = profile.phone;
    if (profile.dateOfBirth !== undefined) {
      data.dateOfBirth = toDatabaseDate(profile.dateOfBirth)!;
    }
    if (profile.city !== undefined) data.city = profile.city;
    if (profile.educationLevel !== undefined) {
      data.educationLevel = profile.educationLevel;
    }
    if (profile.previousQualification !== undefined) {
      data.previousQualification = profile.previousQualification;
    }
    if (profile.academicScore !== undefined) {
      data.academicScore = profile.academicScore;
    }
    if (profile.intendedDestination !== undefined) {
      data.intendedDestination = profile.intendedDestination;
    }
    if (profile.intendedDegree !== undefined) {
      data.intendedDegree = profile.intendedDegree;
    }
    if (profile.preferredSubject !== undefined) {
      data.preferredSubject = profile.preferredSubject;
    }
    if (profile.assignedEmployeeId !== undefined) {
      data.assignedEmployeeId = profile.assignedEmployeeId;
    }
    if (profile.status !== undefined) data.status = profile.status;
    if (profile.notes !== undefined) data.notes = profile.notes || null;

    if (customFields !== undefined) {
      const sanitized = await this.sanitizeCustomFields(
        actor.organizationId,
        customFields,
        false,
      );
      data.customFields =
        sanitized === null
          ? Prisma.JsonNull
          : (sanitized as Prisma.InputJsonValue);
    }

    if (Object.keys(data).length === 0 && academicHistory === undefined) {
      throw new BadRequestException(
        "Provide at least one student field to update",
      );
    }

    try {
      let previousAssigneeId: string | null | undefined;
      const result = await this.prisma.$transaction(async (transaction) => {
        const current = await transaction.student.findFirst({
          where: {
            id: studentId,
            organizationId: actor.organizationId,
            archivedAt: null,
            ...scopeWhere,
          },
          select: {
            id: true,
            reference: true,
            assignedEmployeeId: true,
            assignedEmployee: {
              select: { id: true, firstName: true, lastName: true },
            },
          },
        });
        if (!current) {
          throw new NotFoundException("Student not found");
        }
        previousAssigneeId = current.assignedEmployeeId;
        const previousAssigneeName = current.assignedEmployee
          ? `${current.assignedEmployee.firstName} ${current.assignedEmployee.lastName}`.trim()
          : "Unassigned";

        if (typeof data.reference === "string") {
          const conflicting = await transaction.student.findFirst({
            where: {
              organizationId: actor.organizationId,
              reference: data.reference,
              id: { not: studentId },
            },
            select: { id: true },
          });
          if (conflicting) {
            throw new ConflictException(
              `Student ID "${data.reference}" is already in use in this organization.`,
            );
          }
        }

        const assigneeChanged =
          profile.assignedEmployeeId !== undefined &&
          profile.assignedEmployeeId !== current.assignedEmployeeId;
        let newAssigneeName: string | null = null;

        if (!assigneeChanged) {
          // Do not overwrite or re-validate an unchanged assignment during unrelated edits.
          delete data.assignedEmployeeId;
        } else if (profile.assignedEmployeeId === null) {
          if (
            !this.scope.isAdministrator(actor) &&
            !actor.permissions.includes("students.assign")
          ) {
            throw new ForbiddenException(
              "You do not have permission to unassign students",
            );
          }
          data.assignedEmployeeId = null;
          newAssigneeName = "Unassigned";
        } else if (profile.assignedEmployeeId !== undefined) {
          const assignee = await this.assertAssigneeAvailable(
            transaction,
            actor,
            profile.assignedEmployeeId,
          );
          newAssigneeName = `${assignee.firstName} ${assignee.lastName}`.trim();
        }

        if (Object.keys(data).length > 0) {
          await transaction.student.update({
            where: {
              id_organizationId: {
                id: studentId,
                organizationId: actor.organizationId,
              },
            },
            data,
            select: { id: true },
          });
        }

        if (academicHistory !== undefined) {
          await transaction.studentAcademicRecord.deleteMany({
            where: {
              studentId,
              organizationId: actor.organizationId,
            },
          });
          if (academicHistory.length > 0) {
            await transaction.studentAcademicRecord.createMany({
              data: academicHistory.map((record) =>
                toAcademicRecordData(actor.organizationId, studentId, record),
              ),
            });
          }
        }

        if (assigneeChanged) {
          await transaction.auditLog.create({
            data: {
              organizationId: actor.organizationId,
              actorUserId: actor.id,
              action: "student.reassigned",
              entityType: "Student",
              entityId: studentId,
              metadata: {
                reference: current.reference,
                previousAssigneeId: current.assignedEmployeeId,
                previousAssigneeName,
                newAssigneeId: profile.assignedEmployeeId ?? null,
                newAssigneeName: newAssigneeName ?? "Unassigned",
              } satisfies Prisma.InputJsonObject,
            },
          });
        }

        await transaction.auditLog.create({
          data: {
            organizationId: actor.organizationId,
            actorUserId: actor.id,
            action: "student.updated",
            entityType: "Student",
            entityId: studentId,
            metadata: {
              updatedFields: [
                ...Object.keys(data),
                ...(academicHistory === undefined ? [] : ["academicHistory"]),
              ],
              academicRecordsReplaced: academicHistory?.length ?? null,
            } satisfies Prisma.InputJsonObject,
          },
        });

        const student = await transaction.student.findFirstOrThrow({
          where: { id: studentId, organizationId: actor.organizationId },
          select: studentSelect,
        });
        return toStudentResponse(student);
      });

      if (
        profile.assignedEmployeeId &&
        profile.assignedEmployeeId !== previousAssigneeId &&
        profile.assignedEmployeeId !== actor.id
      ) {
        await this.notifications?.notifySafe({
          organizationId: actor.organizationId,
          userId: profile.assignedEmployeeId,
          title: "New student assigned",
          message: `Student ${result.reference} has been assigned to you.`,
          entityType: "Student",
          entityId: result.id,
          preferenceKey: "newStudentAssignments",
          dedupeMatchMessage: true,
        });
      }

      return result;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException(
          "A student record with this reference already exists in this organization",
        );
      }
      throw error;
    }
  }

  private async sanitizeCustomFields(
    organizationId: string,
    input: Record<string, unknown> | null | undefined,
    isCreate: boolean,
  ): Promise<Record<string, unknown> | null | undefined> {
    if (input === null) {
      if (!isCreate) return null;
      input = {};
    }
    const defs = await this.prisma.customFieldDefinition.findMany({
      where: { organizationId, entityType: "STUDENT", isActive: true },
      select: {
        key: true,
        label: true,
        fieldType: true,
        options: true,
        required: true,
      },
    });
    if (input === undefined && !isCreate) {
      return undefined;
    }

    const source = input ?? {};
    const defMap = new Map(defs.map((d) => [d.key, d]));
    const cleaned: Record<string, unknown> = {};

    for (const [key, rawValue] of Object.entries(source)) {
      const def = defMap.get(key);
      if (!def) continue;

      if (rawValue === undefined || rawValue === null || rawValue === "") {
        continue;
      }

      if (def.fieldType === "CHECKBOX") {
        cleaned[key] = Boolean(rawValue);
        continue;
      }

      if (def.fieldType === "NUMBER") {
        const num = typeof rawValue === "number" ? rawValue : Number(String(rawValue).trim());
        if (!Number.isFinite(num)) {
          throw new BadRequestException(`${def.label} must be a valid number.`);
        }
        cleaned[key] = num;
        continue;
      }

      if (def.fieldType === "DATE") {
        const text = String(rawValue).trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(Date.parse(`${text}T00:00:00.000Z`))) {
          throw new BadRequestException(`${def.label} must be a valid date (YYYY-MM-DD).`);
        }
        cleaned[key] = text;
        continue;
      }

      if (def.fieldType === "EMAIL") {
        const text = String(rawValue).trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) {
          throw new BadRequestException(`${def.label} must be a valid email address.`);
        }
        cleaned[key] = text;
        continue;
      }

      if (def.fieldType === "URL") {
        const text = String(rawValue).trim();
        try {
          const parsed = new URL(text);
          if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
            throw new Error("Invalid protocol");
          }
        } catch {
          throw new BadRequestException(`${def.label} must be a valid http:// or https:// URL.`);
        }
        cleaned[key] = text;
        continue;
      }

      if (def.fieldType === "SELECT") {
        const text = String(rawValue).trim();
        const allowedOptions = Array.isArray(def.options)
          ? def.options.filter((opt): opt is string => typeof opt === "string")
          : [];
        if (allowedOptions.length > 0 && !allowedOptions.includes(text)) {
          throw new BadRequestException(`${def.label} must match one of the configured options.`);
        }
        cleaned[key] = text;
        continue;
      }

      if (def.fieldType === "MULTI_SELECT") {
        const items = Array.isArray(rawValue)
          ? rawValue.map((item) => String(item).trim()).filter(Boolean)
          : [];
        const allowedOptions = Array.isArray(def.options)
          ? def.options.filter((opt): opt is string => typeof opt === "string")
          : [];
        if (allowedOptions.length > 0 && items.some((item) => !allowedOptions.includes(item))) {
          throw new BadRequestException(`${def.label} contains an option that is not configured.`);
        }
        if (items.length > 0) {
          cleaned[key] = Array.from(new Set(items));
        }
        continue;
      }

      cleaned[key] = String(rawValue).trim();
    }

    for (const def of defs) {
      if (!def.required) continue;
      if (!isCreate && !(def.key in source)) continue;
      const value = cleaned[def.key];
      const isMissing =
        value === undefined ||
        value === null ||
        value === "" ||
        (def.fieldType === "CHECKBOX" && value !== true) ||
        (Array.isArray(value) && value.length === 0);
      if (isMissing) {
        throw new BadRequestException(`${def.label} is required.`);
      }
    }

    return cleaned;
  }

  private async assertAssigneeAvailable(
    transaction: Prisma.TransactionClient,
    actor: AuthenticatedUser,
    employeeId: string,
  ): Promise<{ id: string; firstName: string; lastName: string }> {
    const employee = await transaction.user.findFirst({
      where: {
        id: employeeId,
        organizationId: actor.organizationId,
        status: UserStatus.ACTIVE,
        deactivatedAt: null,
      },
      select: { id: true, firstName: true, lastName: true },
    });
    if (!employee) {
      throw new BadRequestException(
        "Assigned employee must be active in this organization",
      );
    }

    await this.scope.assertCanAssignTo(actor, employeeId, "students.assign");
    return employee;
  }
}
