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

    const student = await this.prisma.student.findFirst({
      where: {
        id: studentId,
        organizationId,
        archivedAt: null,
        ...scopeWhere,
      },
      select: studentDetailSelect,
    });

    if (!student) {
      throw new NotFoundException("Student not found");
    }

    const activity = await this.prisma.auditLog.findMany({
      where: {
        organizationId,
        entityType: "Student",
        entityId: student.id,
      },
      orderBy: [{ createdAt: "desc" }],
      take: 25,
      select: {
        id: true,
        action: true,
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
    );

    const viewScope = this.scope.resolveScope(actor, "students", "view");
    const effectiveAssigneeId =
      dto.assignedEmployeeId ?? (viewScope === "assigned" ? actor.id : null);

    try {
      const result = await this.prisma.$transaction(async (transaction) => {
        if (dto.assignedEmployeeId) {
          await this.assertAssigneeAvailable(
            transaction,
            actor,
            dto.assignedEmployeeId,
          );
        }

        const reference = await this.sequences.next(
          transaction,
          actor.organizationId,
          "student",
        );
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
          select: { id: true, assignedEmployeeId: true },
        });
        if (!current) {
          throw new NotFoundException("Student not found");
        }
        previousAssigneeId = current.assignedEmployeeId;

        if (profile.assignedEmployeeId !== undefined) {
          if (
            profile.assignedEmployeeId === null &&
            !this.scope.isAdministrator(actor) &&
            !actor.permissions.includes("students.assign")
          ) {
            throw new ForbiddenException(
              "You do not have permission to unassign students",
            );
          }
          if (profile.assignedEmployeeId === null) {
            data.assignedEmployeeId = null;
          } else {
            await this.assertAssigneeAvailable(
              transaction,
              actor,
              profile.assignedEmployeeId,
            );
          }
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
  ): Promise<Record<string, unknown> | null | undefined> {
    if (input === undefined || input === null) {
      return input;
    }
    const defs = await this.prisma.customFieldDefinition.findMany({
      where: { organizationId, entityType: "STUDENT", isActive: true },
      select: { key: true, label: true, required: true },
    });
    const allowedKeys = new Set(defs.map((d) => d.key));
    const cleaned: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      if (allowedKeys.has(key)) {
        cleaned[key] = value;
      }
    }
    return cleaned;
  }

  private async assertAssigneeAvailable(
    transaction: Prisma.TransactionClient,
    actor: AuthenticatedUser,
    employeeId: string,
  ): Promise<void> {
    const employee = await transaction.user.findFirst({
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
        "Assigned employee must be active in this organization",
      );
    }

    await this.scope.assertCanAssignTo(actor, employeeId, "students.assign");
  }
}
