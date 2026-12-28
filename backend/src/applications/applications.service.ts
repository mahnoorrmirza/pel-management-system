import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { Prisma, UserStatus, VisaStatus } from "../generated/prisma/client";
import { AccessScopeService } from "../auth/access-scope.service";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { ReferenceSequenceService } from "../common/reference-sequence.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import {
  CreateApplicationDto,
  CreateApplicationUpdateDto,
  ListApplicationsQueryDto,
  UpdateApplicationDto,
} from "./applications.dto";

const applicationSelect = {
  id: true,
  organizationId: true,
  reference: true,
  studentId: true,
  country: true,
  university: true,
  program: true,
  intake: true,
  status: true,
  visaStatus: true,
  offerDetails: true,
  submissionDate: true,
  assignedEmployeeId: true,
  createdByUserId: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  student: {
    select: {
      id: true,
      reference: true,
      fullName: true,
      email: true,
      phone: true,
    },
  },
  assignedEmployee: {
    select: { id: true, firstName: true, lastName: true, email: true },
  },
  deadlines: {
    select: { id: true, label: true, dueDate: true, createdAt: true },
    orderBy: [{ dueDate: "asc" }],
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
  updates: {
    select: {
      id: true,
      text: true,
      createdAt: true,
      createdBy: { select: { id: true, firstName: true, lastName: true } },
    },
    orderBy: [{ createdAt: "desc" }],
  },
  _count: {
    select: {
      // Keep compatible with Document tables that have not yet run
      // 20261228000000_trash_document_soft_delete (and pre-regenerate clients).
      documents: true,
      tasks: { where: { archivedAt: null } },
    },
  },
} satisfies Prisma.ApplicationSelect;

function toDate(value: string | null | undefined): Date | null {
  return value ? new Date(`${value.slice(0, 10)}T00:00:00.000Z`) : null;
}

@Injectable()
export class ApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: AccessScopeService,
    private readonly sequences: ReferenceSequenceService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async list(actor: AuthenticatedUser, query: ListApplicationsQueryDto) {
    const scopeWhere = (await this.scope.buildRecordWhere(
      actor,
      "applications",
      "view",
    )) as Prisma.ApplicationWhereInput;

    const conditions: Prisma.ApplicationWhereInput[] = [
      { organizationId: actor.organizationId, archivedAt: null },
      scopeWhere,
    ];
    if (query.status) conditions.push({ status: query.status });
    if (query.visaStatus) conditions.push({ visaStatus: query.visaStatus });
    if (query.country) conditions.push({ country: query.country });
    if (query.intake) conditions.push({ intake: query.intake });
    if (query.studentId) conditions.push({ studentId: query.studentId });
    if (query.assignedEmployeeId) {
      conditions.push({ assignedEmployeeId: query.assignedEmployeeId });
    }

    const search = query.search?.trim();
    if (search) {
      conditions.push({
        OR: [
          { reference: { contains: search } },
          { university: { contains: search } },
          { program: { contains: search } },
          { country: { contains: search } },
          { intake: { contains: search } },
          { student: { fullName: { contains: search } } },
          { student: { reference: { contains: search } } },
        ],
      });
    }

    const where: Prisma.ApplicationWhereInput = { AND: conditions };

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const sortBy = query.sortBy ?? "createdAt";
    const sortOrder = query.sortOrder ?? "desc";

    const [total, data] = await this.prisma.$transaction([
      this.prisma.application.count({ where }),
      this.prisma.application.findMany({
        where,
        select: applicationSelect,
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

  async findOne(actor: AuthenticatedUser, applicationId: string) {
    const scopeWhere = (await this.scope.buildRecordWhere(
      actor,
      "applications",
      "view",
    )) as Prisma.ApplicationWhereInput;

    const app = await this.prisma.application.findFirst({
      where: {
        id: applicationId,
        organizationId: actor.organizationId,
        archivedAt: null,
        ...scopeWhere,
      },
      select: applicationSelect,
    });
    if (!app) {
      throw new NotFoundException("Application not found");
    }
    return app;
  }

  async create(actor: AuthenticatedUser, dto: CreateApplicationDto) {
    const studentScope = (await this.scope.buildRecordWhere(
      actor,
      "students",
      "view",
    )) as Prisma.StudentWhereInput;

    const student = await this.prisma.student.findFirst({
      where: {
        id: dto.studentId,
        organizationId: actor.organizationId,
        archivedAt: null,
        ...studentScope,
      },
      select: { id: true, assignedEmployeeId: true },
    });
    if (!student) {
      throw new NotFoundException("Student not found or outside your permitted scope.");
    }

    const assigneeId = dto.assignedEmployeeId ?? student.assignedEmployeeId ?? actor.id;
    await this.assertValidAssignee(actor, assigneeId);

    const status = dto.status?.trim() || "Draft";
    const visaStatus = dto.visaStatus ?? VisaStatus.NOT_STARTED;
    const submissionDate = toDate(dto.submissionDate);

    return this.prisma.$transaction(async (transaction) => {
      const reference = await this.sequences.next(
        transaction,
        actor.organizationId,
        "application",
      );

      const created = await transaction.application.create({
        data: {
          organizationId: actor.organizationId,
          reference,
          studentId: student.id,
          country: dto.country.trim(),
          university: dto.university.trim(),
          program: dto.program.trim(),
          intake: dto.intake.trim(),
          status,
          visaStatus,
          offerDetails: dto.offerDetails?.trim() || null,
          submissionDate,
          assignedEmployeeId: assigneeId,
          createdByUserId: actor.id,
          notes: dto.notes?.trim() || null,
        },
        select: { id: true, reference: true },
      });

      await transaction.applicationStatusHistory.create({
        data: {
          organizationId: actor.organizationId,
          applicationId: created.id,
          status,
          note: "Application created",
          changedById: actor.id,
        },
      });

      if (dto.deadlines?.length) {
        await transaction.applicationDeadline.createMany({
          data: dto.deadlines.map((d) => ({
            organizationId: actor.organizationId,
            applicationId: created.id,
            label: d.label.trim(),
            dueDate: toDate(d.dueDate)!,
          })),
        });
      }

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "application.created",
          entityType: "Application",
          entityId: created.id,
          metadata: {
            reference: created.reference,
            studentId: student.id,
            university: dto.university.trim(),
          } satisfies Prisma.InputJsonObject,
        },
      });

      return transaction.application.findFirstOrThrow({
        where: { id: created.id, organizationId: actor.organizationId },
        select: applicationSelect,
      });
    });
  }

  async update(
    actor: AuthenticatedUser,
    applicationId: string,
    dto: UpdateApplicationDto,
  ) {
    const scopeWhere = (await this.scope.buildRecordWhere(
      actor,
      "applications",
      "update",
    )) as Prisma.ApplicationWhereInput;

    const existing = await this.prisma.application.findFirst({
      where: {
        id: applicationId,
        organizationId: actor.organizationId,
        archivedAt: null,
        ...scopeWhere,
      },
      select: {
        id: true,
        reference: true,
        status: true,
        assignedEmployeeId: true,
      },
    });
    if (!existing) {
      throw new NotFoundException("Application not found");
    }

    if (dto.assignedEmployeeId !== undefined && dto.assignedEmployeeId !== null) {
      await this.assertValidAssignee(actor, dto.assignedEmployeeId);
    }

    const nextStatus = dto.status?.trim();
    const statusChanged = nextStatus !== undefined && nextStatus !== existing.status;

    const result = await this.prisma.$transaction(async (transaction) => {
      await transaction.application.update({
        where: {
          id_organizationId: {
            id: existing.id,
            organizationId: actor.organizationId,
          },
        },
        data: {
          ...(dto.country !== undefined ? { country: dto.country.trim() } : {}),
          ...(dto.university !== undefined
            ? { university: dto.university.trim() }
            : {}),
          ...(dto.program !== undefined ? { program: dto.program.trim() } : {}),
          ...(dto.intake !== undefined ? { intake: dto.intake.trim() } : {}),
          ...(nextStatus !== undefined ? { status: nextStatus } : {}),
          ...(dto.visaStatus !== undefined ? { visaStatus: dto.visaStatus } : {}),
          ...(dto.offerDetails !== undefined
            ? { offerDetails: dto.offerDetails?.trim() || null }
            : {}),
          ...(dto.submissionDate !== undefined
            ? { submissionDate: toDate(dto.submissionDate) }
            : {}),
          ...(dto.assignedEmployeeId !== undefined
            ? { assignedEmployeeId: dto.assignedEmployeeId }
            : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
        },
      });

      if (statusChanged && nextStatus) {
        await transaction.applicationStatusHistory.create({
          data: {
            organizationId: actor.organizationId,
            applicationId: existing.id,
            status: nextStatus,
            note: dto.statusNote?.trim() || null,
            changedById: actor.id,
          },
        });
      }

      if (dto.deadlines !== undefined) {
        await transaction.applicationDeadline.deleteMany({
          where: {
            applicationId: existing.id,
            organizationId: actor.organizationId,
          },
        });
        if (dto.deadlines.length > 0) {
          await transaction.applicationDeadline.createMany({
            data: dto.deadlines.map((d) => ({
              organizationId: actor.organizationId,
              applicationId: existing.id,
              label: d.label.trim(),
              dueDate: toDate(d.dueDate)!,
            })),
          });
        }
      }

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "application.updated",
          entityType: "Application",
          entityId: existing.id,
          metadata: {
            reference: existing.reference,
            updatedFields: Object.keys(dto),
          } satisfies Prisma.InputJsonObject,
        },
      });

      return transaction.application.findFirstOrThrow({
        where: { id: existing.id, organizationId: actor.organizationId },
        select: applicationSelect,
      });
    });

    if (statusChanged && nextStatus) {
      const recipientId =
        dto.assignedEmployeeId === undefined
          ? existing.assignedEmployeeId
          : dto.assignedEmployeeId;
      if (recipientId && recipientId !== actor.id) {
        await this.notifications?.notifySafe({
          organizationId: actor.organizationId,
          userId: recipientId,
          title: "Application status updated",
          message: `Application ${existing.reference} moved from ${existing.status} to ${nextStatus}.`,
          entityType: "Application",
          entityId: existing.id,
          preferenceKey: "applicationStatusUpdates",
          dedupeMatchMessage: true,
        });
      }
    }

    return result;
  }

  async addUpdate(
    actor: AuthenticatedUser,
    applicationId: string,
    dto: CreateApplicationUpdateDto,
  ) {
    const scopeWhere = (await this.scope.buildRecordWhere(
      actor,
      "applications",
      "update",
    )) as Prisma.ApplicationWhereInput;

    const existing = await this.prisma.application.findFirst({
      where: {
        id: applicationId,
        organizationId: actor.organizationId,
        archivedAt: null,
        ...scopeWhere,
      },
      select: { id: true, reference: true },
    });
    if (!existing) {
      throw new NotFoundException("Application not found");
    }

    return this.prisma.$transaction(async (transaction) => {
      await transaction.applicationUpdate.create({
        data: {
          organizationId: actor.organizationId,
          applicationId: existing.id,
          text: dto.text.trim(),
          createdById: actor.id,
        },
      });

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "application.update_added",
          entityType: "Application",
          entityId: existing.id,
          metadata: { reference: existing.reference } satisfies Prisma.InputJsonObject,
        },
      });

      return transaction.application.findFirstOrThrow({
        where: { id: existing.id, organizationId: actor.organizationId },
        select: applicationSelect,
      });
    });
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
    await this.scope.assertCanAssignTo(actor, employeeId, "applications.assign");
  }
}
