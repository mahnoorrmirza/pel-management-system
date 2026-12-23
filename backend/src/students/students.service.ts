import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, StudentStatus, UserStatus } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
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
  assignedEmployee: {
    select: { id: true, firstName: true, lastName: true, email: true },
  },
  status: true,
  notes: true,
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

function isAdministrator(user: AuthenticatedUser): boolean {
  return user.roles.some((role) => role.key === "admin");
}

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
  constructor(private readonly prisma: PrismaService) {}

  async list(
    actorOrOrganizationId: AuthenticatedUser | string,
    query: ListStudentsQueryDto,
  ) {
    const organizationId =
      typeof actorOrOrganizationId === "string"
        ? actorOrOrganizationId
        : actorOrOrganizationId.organizationId;
    const scope =
      typeof actorOrOrganizationId === "string"
        ? {}
        : this.studentScope(actorOrOrganizationId, "view");
    const where: Prisma.StudentWhereInput = {
      organizationId,
      ...scope,
      ...(query.status ? { status: query.status } : {}),
      ...(query.intendedDestination
        ? { intendedDestination: query.intendedDestination }
        : {}),
      ...(query.educationLevel ? { educationLevel: query.educationLevel } : {}),
      ...(query.assignedEmployeeId
        ? { assignedEmployeeId: query.assignedEmployeeId }
        : {}),
    };

    const search = query.search?.trim();
    if (search) {
      where.OR = [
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
      ];
    }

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
    const scope =
      typeof actorOrOrganizationId === "string"
        ? {}
        : this.studentScope(actorOrOrganizationId, "view");
    const student = await this.prisma.student.findFirst({
      where: { id: studentId, organizationId, ...scope },
      select: studentSelect,
    });

    if (!student) {
      throw new NotFoundException("Student not found");
    }

    return toStudentResponse(student);
  }

  async create(actor: AuthenticatedUser, dto: CreateStudentDto) {
    if (
      !isAdministrator(actor) &&
      !actor.permissions.includes("students.create")
    ) {
      throw new ForbiddenException(
        "You do not have permission to create student records",
      );
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        if (dto.assignedEmployeeId) {
          await this.assertAssigneeAvailable(
            transaction,
            actor,
            dto.assignedEmployeeId,
          );
        }

        const reference = await this.generateNextReference(
          transaction,
          actor.organizationId,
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
            assignedEmployeeId: dto.assignedEmployeeId ?? null,
            status: StudentStatus.NEW_ENQUIRY,
            notes: dto.notes || null,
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
    const scope = this.studentScope(actor, "update");
    const { academicHistory, ...profile } = dto;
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

    if (Object.keys(data).length === 0 && academicHistory === undefined) {
      throw new BadRequestException(
        "Provide at least one student field to update",
      );
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const current = await transaction.student.findFirst({
          where: {
            id: studentId,
            organizationId: actor.organizationId,
            ...scope,
          },
          select: { id: true },
        });
        if (!current) {
          throw new NotFoundException("Student not found");
        }

        if (profile.assignedEmployeeId !== undefined) {
          if (
            profile.assignedEmployeeId === null &&
            !isAdministrator(actor) &&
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
      select: { id: true, managerId: true },
    });
    if (!employee) {
      throw new BadRequestException(
        "Assigned employee must be active in this organization",
      );
    }

    if (isAdministrator(actor) || employeeId === actor.id) {
      return;
    }
    if (
      actor.permissions.includes("students.assign") &&
      employee.managerId === actor.id
    ) {
      return;
    }
    throw new ForbiddenException(
      "You cannot assign students outside your permitted team",
    );
  }

  private studentScope(
    actor: AuthenticatedUser,
    operation: "view" | "update",
  ): Prisma.StudentWhereInput {
    if (isAdministrator(actor)) {
      return {};
    }

    const allPermission =
      operation === "view" ? "students.view.all" : "students.update.all";
    const teamPermission =
      operation === "view" ? "students.view.team" : "students.update.team";
    const assignedPermission =
      operation === "view"
        ? "students.view.assigned"
        : "students.update.assigned";

    if (actor.permissions.includes(allPermission)) {
      return {};
    }
    if (actor.permissions.includes(teamPermission)) {
      return {
        OR: [
          { assignedEmployeeId: actor.id },
          {
            assignedEmployee: {
              is: { managerId: actor.id },
            },
          },
        ],
      };
    }
    if (actor.permissions.includes(assignedPermission)) {
      return { assignedEmployeeId: actor.id };
    }
    throw new ForbiddenException(
      operation === "view"
        ? "You do not have permission to view student records"
        : "You do not have permission to update student records",
    );
  }

  private async generateNextReference(
    transaction: Prisma.TransactionClient,
    organizationId: string,
  ): Promise<string> {
    const organizations = await transaction.$queryRaw<{ id: string }[]>`
      SELECT id
      FROM Organization
      WHERE id = ${organizationId}
      FOR UPDATE
    `;
    if (organizations.length === 0) {
      throw new NotFoundException("Organization not found");
    }

    const year = new Date().getUTCFullYear();
    const prefix = `PEL-${year}-`;
    const nextYearPrefix = `PEL-${year + 1}-`;
    const existing = await transaction.student.findMany({
      where: {
        organizationId,
        reference: { gte: prefix, lt: nextYearPrefix },
      },
      select: { reference: true },
    });
    const sequence = existing.reduce((highest, { reference }) => {
      const match = new RegExp(`^PEL-${year}-(\\d+)$`).exec(reference);
      return match ? Math.max(highest, Number(match[1])) : highest;
    }, 0);

    return `${prefix}${String(sequence + 1).padStart(4, "0")}`;
  }
}
