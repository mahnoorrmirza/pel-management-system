import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  FollowUpInteractionType,
  Prisma,
  TaskPriority,
  TaskStatus,
  UserStatus,
} from "../generated/prisma/client";
import { AccessScopeService } from "../auth/access-scope.service";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { PrismaService } from "../prisma/prisma.service";
import {
  CompleteTaskDto,
  CreateFollowUpDto,
  CreateTaskDto,
  ListFollowUpsQueryDto,
  ListTasksQueryDto,
  UpdateTaskDto,
} from "./tasks.dto";

const taskSelect = {
  id: true,
  organizationId: true,
  title: true,
  description: true,
  category: true,
  priority: true,
  status: true,
  dueAt: true,
  completedAt: true,
  notes: true,
  studentId: true,
  leadId: true,
  applicationId: true,
  assignedEmployeeId: true,
  createdByUserId: true,
  createdAt: true,
  updatedAt: true,
  student: {
    select: { id: true, reference: true, fullName: true },
  },
  lead: {
    select: { id: true, reference: true, fullName: true },
  },
  application: {
    select: { id: true, reference: true, university: true, program: true },
  },
  assignedEmployee: {
    select: { id: true, firstName: true, lastName: true, email: true },
  },
  createdBy: {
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
  followUps: {
    select: {
      id: true,
      interactionType: true,
      notes: true,
      occurredAt: true,
      nextFollowUpAt: true,
      author: { select: { id: true, firstName: true, lastName: true } },
    },
    orderBy: [{ occurredAt: "desc" }],
  },
} satisfies Prisma.TaskSelect;

const followUpSelect = {
  id: true,
  taskId: true,
  studentId: true,
  leadId: true,
  interactionType: true,
  notes: true,
  occurredAt: true,
  nextFollowUpAt: true,
  nextFollowUpCompleted: true,
  author: { select: { id: true, firstName: true, lastName: true } },
  student: { select: { id: true, reference: true, fullName: true } },
  lead: { select: { id: true, reference: true, fullName: true } },
  task: { select: { id: true, title: true, status: true } },
} satisfies Prisma.FollowUpSelect;

function parseDateTime(value: string): Date {
  return value.length <= 10 ? new Date(`${value}T12:00:00.000Z`) : new Date(value);
}

function getTodayUtcBounds() {
  const now = new Date();
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { start, end };
}

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: AccessScopeService,
  ) {}

  async list(actor: AuthenticatedUser, query: ListTasksQueryDto) {
    const scopeWhere = (await this.scope.buildRecordWhere(
      actor,
      "tasks",
      "view",
    )) as Prisma.TaskWhereInput;

    const conditions: Prisma.TaskWhereInput[] = [
      { organizationId: actor.organizationId, archivedAt: null },
      scopeWhere,
    ];

    if (query.status) conditions.push({ status: query.status });
    if (query.priority) conditions.push({ priority: query.priority });
    if (query.category) conditions.push({ category: query.category });
    if (query.studentId) conditions.push({ studentId: query.studentId });
    if (query.leadId) conditions.push({ leadId: query.leadId });
    if (query.applicationId) conditions.push({ applicationId: query.applicationId });
    if (query.assignedEmployeeId) {
      conditions.push({ assignedEmployeeId: query.assignedEmployeeId });
    }

    const { start, end } = getTodayUtcBounds();
    switch (query.view) {
      case "open":
        conditions.push({
          status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS] },
        });
        break;
      case "overdue":
        conditions.push({
          status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS] },
          dueAt: { lt: start },
        });
        break;
      case "today":
        conditions.push({
          status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS] },
          dueAt: { gte: start, lt: end },
        });
        break;
      case "upcoming":
        conditions.push({
          status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS] },
          dueAt: { gte: end },
        });
        break;
      case "completed":
        conditions.push({ status: TaskStatus.COMPLETED });
        break;
      case "mine":
        conditions.push({ assignedEmployeeId: actor.id });
        break;
      case "team": {
        const teamIds = await this.scope.getTeamUserIds(actor);
        conditions.push({ assignedEmployeeId: { in: teamIds } });
        break;
      }
      default:
        break;
    }

    const search = query.search?.trim();
    if (search) {
      conditions.push({
        OR: [
          { title: { contains: search } },
          { description: { contains: search } },
          { category: { contains: search } },
          { student: { fullName: { contains: search } } },
          { lead: { fullName: { contains: search } } },
          { application: { university: { contains: search } } },
        ],
      });
    }

    const where: Prisma.TaskWhereInput = { AND: conditions };
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const sortOrder = query.sortOrder ?? "asc";

    const [total, data] = await this.prisma.$transaction([
      this.prisma.task.count({ where }),
      this.prisma.task.findMany({
        where,
        select: taskSelect,
        orderBy: [{ dueAt: sortOrder }, { createdAt: "desc" }],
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

  async findOne(actor: AuthenticatedUser, taskId: string) {
    const scopeWhere = (await this.scope.buildRecordWhere(
      actor,
      "tasks",
      "view",
    )) as Prisma.TaskWhereInput;

    const task = await this.prisma.task.findFirst({
      where: {
        id: taskId,
        organizationId: actor.organizationId,
        archivedAt: null,
        ...scopeWhere,
      },
      select: taskSelect,
    });
    if (!task) {
      throw new NotFoundException("Task not found");
    }
    return task;
  }

  async create(actor: AuthenticatedUser, dto: CreateTaskDto) {
    // Only default to creator when assignedEmployeeId is omitted; preserve explicit null (Unassigned)
    // and never inherit a related student's assignee.
    const assigneeId =
      dto.assignedEmployeeId === undefined ? actor.id : dto.assignedEmployeeId;
    if (assigneeId !== null) {
      await this.assertValidAssignee(actor, assigneeId);
    }
    await this.assertLinkedEntitiesExist(actor, dto);

    const status = dto.status ?? TaskStatus.PENDING;
    const dueAt = parseDateTime(dto.dueAt);

    return this.prisma.$transaction(async (transaction) => {
      const created = await transaction.task.create({
        data: {
          organizationId: actor.organizationId,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          category: dto.category.trim(),
          priority: dto.priority ?? TaskPriority.MEDIUM,
          status,
          dueAt,
          completedAt: status === TaskStatus.COMPLETED ? new Date() : null,
          notes: dto.notes?.trim() || null,
          studentId: dto.studentId ?? null,
          leadId: dto.leadId ?? null,
          applicationId: dto.applicationId ?? null,
          assignedEmployeeId: assigneeId,
          createdByUserId: actor.id,
        },
        select: { id: true, title: true },
      });

      await transaction.taskStatusHistory.create({
        data: {
          organizationId: actor.organizationId,
          taskId: created.id,
          status,
          note: "Task created",
          changedById: actor.id,
        },
      });

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "task.created",
          entityType: "Task",
          entityId: created.id,
          metadata: {
            title: created.title,
            assignedEmployeeId: assigneeId,
            createdByUserId: actor.id,
          } satisfies Prisma.InputJsonObject,
        },
      });

      return transaction.task.findFirstOrThrow({
        where: { id: created.id, organizationId: actor.organizationId },
        select: taskSelect,
      });
    });
  }

  async update(actor: AuthenticatedUser, taskId: string, dto: UpdateTaskDto) {
    const scopeWhere = (await this.scope.buildRecordWhere(
      actor,
      "tasks",
      "update",
    )) as Prisma.TaskWhereInput;

    const existing = await this.prisma.task.findFirst({
      where: {
        id: taskId,
        organizationId: actor.organizationId,
        archivedAt: null,
        ...scopeWhere,
      },
      select: {
        id: true,
        title: true,
        status: true,
        assignedEmployeeId: true,
        createdByUserId: true,
        assignedEmployee: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    });
    if (!existing) {
      throw new NotFoundException("Task not found");
    }

    const assigneeChanged =
      dto.assignedEmployeeId !== undefined &&
      dto.assignedEmployeeId !== existing.assignedEmployeeId;

    let newAssigneeName: string | null = null;
    if (assigneeChanged) {
      if (dto.assignedEmployeeId === null) {
        if (
          !this.scope.isAdministrator(actor) &&
          !actor.permissions.includes("tasks.assign") &&
          existing.assignedEmployeeId !== actor.id
        ) {
          throw new ForbiddenException(
            "You do not have permission to unassign tasks.",
          );
        }
        newAssigneeName = "Unassigned";
      } else if (dto.assignedEmployeeId !== undefined) {
        const assignee = await this.assertValidAssignee(
          actor,
          dto.assignedEmployeeId,
        );
        newAssigneeName = `${assignee.firstName} ${assignee.lastName}`.trim();
      }
    }
    await this.assertLinkedEntitiesExist(actor, dto);

    const statusChanged = dto.status !== undefined && dto.status !== existing.status;
    const previousAssigneeName = existing.assignedEmployee
      ? `${existing.assignedEmployee.firstName} ${existing.assignedEmployee.lastName}`.trim()
      : "Unassigned";

    return this.prisma.$transaction(async (transaction) => {
      await transaction.task.update({
        where: {
          id_organizationId: {
            id: existing.id,
            organizationId: actor.organizationId,
          },
        },
        data: {
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description?.trim() || null }
            : {}),
          ...(dto.category !== undefined ? { category: dto.category.trim() } : {}),
          ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
          ...(dto.status !== undefined
            ? {
                status: dto.status,
                completedAt:
                  dto.status === TaskStatus.COMPLETED ? new Date() : null,
              }
            : {}),
          ...(dto.dueAt !== undefined ? { dueAt: parseDateTime(dto.dueAt) } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
          ...(dto.studentId !== undefined ? { studentId: dto.studentId } : {}),
          ...(dto.leadId !== undefined ? { leadId: dto.leadId } : {}),
          ...(dto.applicationId !== undefined
            ? { applicationId: dto.applicationId }
            : {}),
          ...(assigneeChanged
            ? { assignedEmployeeId: dto.assignedEmployeeId }
            : {}),
        },
      });

      const reassignmentNote = assigneeChanged
        ? `Reassigned from ${previousAssigneeName} to ${newAssigneeName ?? "Unassigned"}`
        : null;

      if (statusChanged || reassignmentNote) {
        const noteParts = [dto.statusNote?.trim() || null, reassignmentNote].filter(
          (part): part is string => Boolean(part),
        );
        await transaction.taskStatusHistory.create({
          data: {
            organizationId: actor.organizationId,
            taskId: existing.id,
            status: dto.status ?? existing.status,
            note: noteParts.length > 0 ? noteParts.join(" · ") : null,
            changedById: actor.id,
          },
        });
      }

      if (assigneeChanged) {
        await transaction.auditLog.create({
          data: {
            organizationId: actor.organizationId,
            actorUserId: actor.id,
            action: "task.reassigned",
            entityType: "Task",
            entityId: existing.id,
            metadata: {
              title: existing.title,
              previousAssigneeId: existing.assignedEmployeeId,
              previousAssigneeName,
              newAssigneeId: dto.assignedEmployeeId ?? null,
              newAssigneeName: newAssigneeName ?? "Unassigned",
            } satisfies Prisma.InputJsonObject,
          },
        });
      }

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "task.updated",
          entityType: "Task",
          entityId: existing.id,
          metadata: {
            title: existing.title,
            updatedFields: Object.keys(dto),
          } satisfies Prisma.InputJsonObject,
        },
      });

      return transaction.task.findFirstOrThrow({
        where: { id: existing.id, organizationId: actor.organizationId },
        select: taskSelect,
      });
    });
  }

  async complete(actor: AuthenticatedUser, taskId: string, dto: CompleteTaskDto) {
    const scopeWhere = (await this.scope.buildRecordWhere(
      actor,
      "tasks",
      "update",
    )) as Prisma.TaskWhereInput;

    const existing = await this.prisma.task.findFirst({
      where: {
        id: taskId,
        organizationId: actor.organizationId,
        archivedAt: null,
        ...scopeWhere,
      },
      select: { id: true, title: true },
    });
    if (!existing) {
      throw new NotFoundException("Task not found");
    }

    return this.prisma.$transaction(async (transaction) => {
      await transaction.task.update({
        where: {
          id_organizationId: {
            id: existing.id,
            organizationId: actor.organizationId,
          },
        },
        data: {
          status: TaskStatus.COMPLETED,
          completedAt: new Date(),
        },
      });

      await transaction.taskStatusHistory.create({
        data: {
          organizationId: actor.organizationId,
          taskId: existing.id,
          status: TaskStatus.COMPLETED,
          note: dto.note?.trim() || "Marked complete",
          changedById: actor.id,
        },
      });

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "task.completed",
          entityType: "Task",
          entityId: existing.id,
          metadata: { title: existing.title } satisfies Prisma.InputJsonObject,
        },
      });

      return transaction.task.findFirstOrThrow({
        where: { id: existing.id, organizationId: actor.organizationId },
        select: taskSelect,
      });
    });
  }

  async listFollowUps(actor: AuthenticatedUser, query: ListFollowUpsQueryDto) {
    const scope = this.scope.resolveScope(actor, "tasks", "view");
    const taskScope =
      scope === "all"
        ? null
        : ((await this.scope.buildRecordWhere(
            actor,
            "tasks",
            "view",
          )) as Prisma.TaskWhereInput);

    const conditions: Prisma.FollowUpWhereInput[] = [
      { organizationId: actor.organizationId },
    ];
    if (query.studentId) conditions.push({ studentId: query.studentId });
    if (query.leadId) conditions.push({ leadId: query.leadId });
    if (query.taskId) conditions.push({ taskId: query.taskId });

    if (taskScope) {
      const orClauses: Prisma.FollowUpWhereInput[] = [
        scope === "team"
          ? { authorUserId: { in: await this.scope.getTeamUserIds(actor) } }
          : { authorUserId: actor.id },
        { task: taskScope },
      ];

      if (this.scope.resolveScope(actor, "students", "view") !== "none") {
        const studentScope = (await this.scope.buildRecordWhere(
          actor,
          "students",
          "view",
        )) as Prisma.StudentWhereInput;
        orClauses.push({ student: studentScope });
      }
      if (this.scope.resolveScope(actor, "leads", "view") !== "none") {
        const leadScope = (await this.scope.buildRecordWhere(
          actor,
          "leads",
          "view",
        )) as Prisma.LeadWhereInput;
        orClauses.push({ lead: leadScope });
      }
      conditions.push({ OR: orClauses });
    }

    const where: Prisma.FollowUpWhereInput = { AND: conditions };

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;

    const [total, data] = await this.prisma.$transaction([
      this.prisma.followUp.count({ where }),
      this.prisma.followUp.findMany({
        where,
        select: followUpSelect,
        orderBy: [{ occurredAt: "desc" }],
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

  async createFollowUp(actor: AuthenticatedUser, dto: CreateFollowUpDto) {
    await this.assertLinkedEntitiesExist(actor, {
      studentId: dto.studentId,
      leadId: dto.leadId,
      applicationId: undefined,
    });

    if (dto.taskId) {
      const taskScope = (await this.scope.buildRecordWhere(
        actor,
        "tasks",
        "view",
      )) as Prisma.TaskWhereInput;
      const task = await this.prisma.task.findFirst({
        where: {
          AND: [
            {
              id: dto.taskId,
              organizationId: actor.organizationId,
              archivedAt: null,
            },
            taskScope,
          ],
        },
        select: { id: true },
      });
      if (!task) {
        throw new BadRequestException(
          "Linked task not found or outside your permitted scope.",
        );
      }
    }

    return this.prisma.$transaction(async (transaction) => {
      const followUp = await transaction.followUp.create({
        data: {
          organizationId: actor.organizationId,
          taskId: dto.taskId ?? null,
          studentId: dto.studentId ?? null,
          leadId: dto.leadId ?? null,
          interactionType: dto.interactionType ?? FollowUpInteractionType.CALL,
          authorUserId: actor.id,
          notes: dto.notes.trim(),
          occurredAt: dto.occurredAt ? parseDateTime(dto.occurredAt) : new Date(),
          nextFollowUpAt: dto.nextFollowUpAt
            ? parseDateTime(dto.nextFollowUpAt)
            : null,
        },
        select: followUpSelect,
      });

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "follow_up.logged",
          entityType: "FollowUp",
          entityId: followUp.id,
        },
      });

      return followUp;
    });
  }

  private async assertLinkedEntitiesExist(
    actor: AuthenticatedUser,
    input: {
      studentId?: string | null;
      leadId?: string | null;
      applicationId?: string | null;
    },
  ) {
    if (input.studentId) {
      const studentScope = (await this.scope.buildRecordWhere(
        actor,
        "students",
        "view",
      )) as Prisma.StudentWhereInput;
      const exists = await this.prisma.student.findFirst({
        where: {
          AND: [
            {
              id: input.studentId,
              organizationId: actor.organizationId,
              archivedAt: null,
            },
            studentScope,
          ],
        },
        select: { id: true },
      });
      if (!exists) {
        throw new BadRequestException(
          "Linked student not found or outside your permitted scope.",
        );
      }
    }
    if (input.leadId) {
      const leadScope = (await this.scope.buildRecordWhere(
        actor,
        "leads",
        "view",
      )) as Prisma.LeadWhereInput;
      const exists = await this.prisma.lead.findFirst({
        where: {
          AND: [
            {
              id: input.leadId,
              organizationId: actor.organizationId,
              archivedAt: null,
            },
            leadScope,
          ],
        },
        select: { id: true },
      });
      if (!exists) {
        throw new BadRequestException(
          "Linked enquiry not found or outside your permitted scope.",
        );
      }
    }
    if (input.applicationId) {
      const applicationScope = (await this.scope.buildRecordWhere(
        actor,
        "applications",
        "view",
      )) as Prisma.ApplicationWhereInput;
      const exists = await this.prisma.application.findFirst({
        where: {
          AND: [
            {
              id: input.applicationId,
              organizationId: actor.organizationId,
              archivedAt: null,
            },
            applicationScope,
          ],
        },
        select: { id: true },
      });
      if (!exists) {
        throw new BadRequestException(
          "Linked application not found or outside your permitted scope.",
        );
      }
    }
  }

  private async assertValidAssignee(actor: AuthenticatedUser, employeeId: string) {
    const employee = await this.prisma.user.findFirst({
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
        "Assigned employee must be an active member of this organization.",
      );
    }
    await this.scope.assertCanAssignTo(actor, employeeId, "tasks.assign");
    return employee;
  }
}
