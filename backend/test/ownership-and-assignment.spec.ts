import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BadRequestException,
  ExecutionContext,
  ForbiddenException,
} from "@nestjs/common";
import { PATH_METADATA } from "@nestjs/common/constants";
import { Reflector } from "@nestjs/core";
import { AccessScopeService } from "../src/auth/access-scope.service";
import { PermissionsGuard } from "../src/auth/guards/permissions.guard";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import { EmployeesController } from "../src/employees/employees.controller";
import { EmployeesService } from "../src/employees/employees.service";
import { StudentStatus, TaskPriority, TaskStatus, UserStatus } from "../src/generated/prisma/client";
import { PrismaService } from "../src/prisma/prisma.service";
import { ReferenceSequenceService } from "../src/common/reference-sequence.service";
import { StudentsService } from "../src/students/students.service";
import { TasksService } from "../src/tasks/tasks.service";

const ORG_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ORG_ID = "99999999-9999-4999-8999-999999999999";

const ADMIN_ID = "aaaa1111-1111-4111-8111-111111111111";
const MANAGER_ID = "bbbb2222-2222-4222-8222-222222222222";
const EMP_A_ID = "cccc3333-3333-4333-8333-333333333333";
const EMP_B_ID = "dddd4444-4444-4444-8444-444444444444";
const EMP_OUTSIDE_TEAM_ID = "eeee5555-5555-4555-8555-555555555555";
const INACTIVE_ID = "ffff6666-6666-4666-8666-666666666666";
const CROSS_ORG_ID = "00007777-7777-4777-8777-777777777777";
const STUDENT_ID = "12121212-1212-4212-8212-121212121212";
const TASK_ID = "34343434-3434-4434-8434-343434343434";

const USERS = [
  {
    id: ADMIN_ID,
    organizationId: ORG_ID,
    firstName: "Amina",
    lastName: "Admin",
    email: "admin@pel.test",
    jobTitle: "Director",
    department: "Management",
    managerId: null,
    status: UserStatus.ACTIVE,
    deactivatedAt: null,
  },
  {
    id: MANAGER_ID,
    organizationId: ORG_ID,
    firstName: "Bilal",
    lastName: "Manager",
    email: "manager@pel.test",
    jobTitle: "Team Lead",
    department: "Admissions",
    managerId: ADMIN_ID,
    status: UserStatus.ACTIVE,
    deactivatedAt: null,
  },
  {
    id: EMP_A_ID,
    organizationId: ORG_ID,
    firstName: "Sana",
    lastName: "Counselor",
    email: "sana@pel.test",
    jobTitle: "Counselor",
    department: "Admissions",
    managerId: MANAGER_ID,
    status: UserStatus.ACTIVE,
    deactivatedAt: null,
  },
  {
    id: EMP_B_ID,
    organizationId: ORG_ID,
    firstName: "Hamza",
    lastName: "Officer",
    email: "hamza@pel.test",
    jobTitle: "Visa Officer",
    department: "Visas",
    managerId: ADMIN_ID,
    status: UserStatus.ACTIVE,
    deactivatedAt: null,
  },
  {
    id: EMP_OUTSIDE_TEAM_ID,
    organizationId: ORG_ID,
    firstName: "Zain",
    lastName: "Peer",
    email: "zain@pel.test",
    jobTitle: "Counselor",
    department: "Marketing",
    managerId: null,
    status: UserStatus.ACTIVE,
    deactivatedAt: null,
  },
  {
    id: INACTIVE_ID,
    organizationId: ORG_ID,
    firstName: "Old",
    lastName: "Member",
    email: "old@pel.test",
    jobTitle: "Counselor",
    department: "Admissions",
    managerId: MANAGER_ID,
    status: UserStatus.DEACTIVATED,
    deactivatedAt: new Date("2026-01-01T00:00:00.000Z"),
  },
  {
    id: CROSS_ORG_ID,
    organizationId: OTHER_ORG_ID,
    firstName: "Other",
    lastName: "Org",
    email: "other@external.test",
    jobTitle: "Counselor",
    department: "External",
    managerId: null,
    status: UserStatus.ACTIVE,
    deactivatedAt: null,
  },
];

function makeActor(
  id: string,
  roleKey: "admin" | "manager" | "employee",
  permissions: string[],
): AuthenticatedUser {
  const user = USERS.find((candidate) => candidate.id === id)!;
  return {
    id: user.id,
    organizationId: user.organizationId,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: null,
    managerId: user.managerId,
    mustChangePassword: false,
    roles: [{ id: `role-${roleKey}`, key: roleKey, name: roleKey }],
    permissions,
    sessionId: "sess-1",
  };
}

function makeUserPrisma() {
  return {
    user: {
      findMany: async ({ where }: { where: Record<string, unknown> }) => {
        return USERS.filter((user) => {
          if (where.organizationId && user.organizationId !== where.organizationId) {
            return false;
          }
          if (where.status && user.status !== where.status) {
            return false;
          }
          if ("deactivatedAt" in where && where.deactivatedAt === null && user.deactivatedAt !== null) {
            return false;
          }
          if (where.id && typeof where.id === "object" && "in" in (where.id as object)) {
            const ids = (where.id as { in: string[] }).in;
            if (!ids.includes(user.id)) return false;
          } else if (typeof where.id === "string" && user.id !== where.id) {
            return false;
          }
          return true;
        });
      },
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        return (
          USERS.find((user) => {
            if (where.id && user.id !== where.id) return false;
            if (where.organizationId && user.organizationId !== where.organizationId) {
              return false;
            }
            if (where.status && user.status !== where.status) return false;
            if ("deactivatedAt" in where && where.deactivatedAt === null && user.deactivatedAt !== null) {
              return false;
            }
            return true;
          }) ?? null
        );
      },
    },
  };
}

test("employee with tasks.assign can assign a task to an active same-org peer, while manager team scope stays enforced", async () => {
  const prisma = makeUserPrisma() as unknown as PrismaService;
  const scope = new AccessScopeService(prisma);

  const employeeWithAssign = makeActor(EMP_A_ID, "employee", [
    "students.view",
    "students.view.all",
    "tasks.view",
    "tasks.view.assigned",
    "tasks.manage",
    "tasks.assign",
  ]);
  const employeeWithoutAssign = makeActor(EMP_A_ID, "employee", [
    "tasks.view",
    "tasks.view.assigned",
    "tasks.manage",
  ]);
  const teamManager = makeActor(MANAGER_ID, "manager", [
    "tasks.view",
    "tasks.view.team",
    "tasks.update.team",
    "tasks.manage",
    "tasks.assign",
  ]);

  // Employee with tasks.assign (and no team-scoped restriction) can assign to peer in same org.
  await scope.assertCanAssignTo(employeeWithAssign, EMP_B_ID, "tasks.assign");

  // Employee without tasks.assign can assign to self, not to a peer.
  await scope.assertCanAssignTo(employeeWithoutAssign, EMP_A_ID, "tasks.assign");
  await assert.rejects(
    () => scope.assertCanAssignTo(employeeWithoutAssign, EMP_B_ID, "tasks.assign"),
    ForbiddenException,
  );

  // Team-scoped manager can assign to direct report (EMP_A), not outside reporting team.
  await scope.assertCanAssignTo(teamManager, EMP_A_ID, "tasks.assign");
  await assert.rejects(
    () => scope.assertCanAssignTo(teamManager, EMP_OUTSIDE_TEAM_ID, "tasks.assign"),
    ForbiddenException,
  );
});

test("listAssignable returns active same-org peers for employee with tasks.assign without employees.view", async () => {
  const prisma = makeUserPrisma() as unknown as PrismaService;
  const service = new EmployeesService(prisma, new AccessScopeService(prisma));

  const employeeWithAssign = makeActor(EMP_A_ID, "employee", [
    "tasks.view",
    "tasks.view.assigned",
    "tasks.manage",
    "tasks.assign",
  ]);
  const result = await service.listAssignable(employeeWithAssign, "tasks.assign");
  const ids = result.map((emp) => emp.id);

  assert.ok(ids.includes(EMP_A_ID));
  assert.ok(ids.includes(EMP_B_ID));
  assert.ok(ids.includes(EMP_OUTSIDE_TEAM_ID));
  assert.ok(!ids.includes(INACTIVE_ID), "inactive user must not be assignable");
  assert.ok(!ids.includes(CROSS_ORG_ID), "cross-org user must not be assignable");
});

test("task creation preserves explicit peer assignee, creator identity, and rejects inactive or cross-org assignees", async () => {
  const createdTasks: Record<string, unknown>[] = [];
  const auditLogs: Record<string, unknown>[] = [];
  const statusHistory: Record<string, unknown>[] = [];
  const userPrisma = makeUserPrisma();

  const prisma = {
    ...userPrisma,
    student: {
      findFirst: async () => ({ id: STUDENT_ID, assignedEmployeeId: EMP_OUTSIDE_TEAM_ID }),
    },
    task: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        createdTasks.push(data);
        return { id: TASK_ID, title: data.title };
      },
      findFirstOrThrow: async () => ({
        id: TASK_ID,
        title: "Collect passport",
        assignedEmployeeId: createdTasks.at(-1)?.assignedEmployeeId ?? null,
        createdByUserId: createdTasks.at(-1)?.createdByUserId ?? null,
      }),
    },
    taskStatusHistory: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        statusHistory.push(data);
        return data;
      },
    },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        auditLogs.push(data);
        return data;
      },
    },
    $transaction: async <T>(cb: (tx: unknown) => Promise<T>) => cb(prisma),
  } as unknown as PrismaService;

  const service = new TasksService(prisma, new AccessScopeService(prisma));
  const empA = makeActor(EMP_A_ID, "employee", [
    "students.view",
    "students.view.all",
    "tasks.view",
    "tasks.view.assigned",
    "tasks.manage",
    "tasks.assign",
  ]);

  // Assigning to EMP_B while linked to student owned by EMP_OUTSIDE_TEAM must keep EMP_B (never inherit student's owner).
  const created = await service.create(empA, {
    title: "Collect passport",
    category: "Documents",
    priority: TaskPriority.HIGH,
    dueAt: "2027-01-15",
    studentId: STUDENT_ID,
    assignedEmployeeId: EMP_B_ID,
  });

  assert.equal(created.assignedEmployeeId, EMP_B_ID);
  assert.equal(created.createdByUserId, EMP_A_ID);
  assert.equal(statusHistory.length, 1);
  assert.equal((auditLogs[0].metadata as Record<string, unknown>).assignedEmployeeId, EMP_B_ID);
  assert.equal((auditLogs[0].metadata as Record<string, unknown>).createdByUserId, EMP_A_ID);

  // Explicit null creates an unassigned task instead of silently defaulting to creator.
  const unassigned = await service.create(empA, {
    title: "Unassigned triage task",
    category: "General",
    dueAt: "2027-01-16",
    assignedEmployeeId: null,
  });
  assert.equal(unassigned.assignedEmployeeId, null);
  assert.equal(unassigned.createdByUserId, EMP_A_ID);

  // Rejects inactive and cross-org assignees.
  await assert.rejects(
    () =>
      service.create(empA, {
        title: "Invalid inactive",
        category: "General",
        dueAt: "2027-01-17",
        assignedEmployeeId: INACTIVE_ID,
      }),
    BadRequestException,
  );
  await assert.rejects(
    () =>
      service.create(empA, {
        title: "Invalid cross-org",
        category: "General",
        dueAt: "2027-01-17",
        assignedEmployeeId: CROSS_ORG_ID,
      }),
    BadRequestException,
  );
});

test("task reassignment preserves creator and logs previous and new assignee in history and audit log", async () => {
  const updatedPayloads: Record<string, unknown>[] = [];
  const auditLogs: Array<{ action: string; metadata: Record<string, unknown> }> = [];
  const statusHistory: Record<string, unknown>[] = [];
  const userPrisma = makeUserPrisma();

  const prisma = {
    ...userPrisma,
    task: {
      findFirst: async () => ({
        id: TASK_ID,
        title: "Verify transcript",
        status: TaskStatus.PENDING,
        assignedEmployeeId: EMP_A_ID,
        createdByUserId: ADMIN_ID,
        assignedEmployee: { id: EMP_A_ID, firstName: "Sana", lastName: "Counselor" },
      }),
      update: async ({ data }: { data: Record<string, unknown> }) => {
        updatedPayloads.push(data);
        return { id: TASK_ID };
      },
      findFirstOrThrow: async () => ({
        id: TASK_ID,
        title: "Verify transcript",
        assignedEmployeeId: EMP_B_ID,
        createdByUserId: ADMIN_ID,
      }),
    },
    taskStatusHistory: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        statusHistory.push(data);
        return data;
      },
    },
    auditLog: {
      create: async ({ data }: { data: { action: string; metadata: Record<string, unknown> } }) => {
        auditLogs.push(data);
        return data;
      },
    },
    $transaction: async <T>(cb: (tx: unknown) => Promise<T>) => cb(prisma),
  } as unknown as PrismaService;

  const service = new TasksService(prisma, new AccessScopeService(prisma));
  const empA = makeActor(EMP_A_ID, "employee", [
    "tasks.view",
    "tasks.view.assigned",
    "tasks.update.assigned",
    "tasks.manage",
    "tasks.assign",
  ]);

  const result = await service.update(empA, TASK_ID, {
    assignedEmployeeId: EMP_B_ID,
  });

  assert.equal(result.assignedEmployeeId, EMP_B_ID);
  assert.equal(result.createdByUserId, ADMIN_ID);
  assert.equal("createdByUserId" in updatedPayloads[0], false);
  assert.equal(statusHistory.length, 1);
  assert.match(String(statusHistory[0].note), /Sana Counselor/);
  assert.match(String(statusHistory[0].note), /Hamza Officer/);

  const reassignAudit = auditLogs.find((entry) => entry.action === "task.reassigned");
  assert.ok(reassignAudit, "task.reassigned audit log must be written");
  assert.equal(reassignAudit.metadata.previousAssigneeId, EMP_A_ID);
  assert.equal(reassignAudit.metadata.newAssigneeId, EMP_B_ID);
  assert.equal(reassignAudit.metadata.previousAssigneeName, "Sana Counselor");
  assert.equal(reassignAudit.metadata.newAssigneeName, "Hamza Officer");
});

test("editing unrelated student fields preserves existing assignedEmployeeId even without reassigning", async () => {
  const updatedPayloads: Record<string, unknown>[] = [];
  const auditLogs: Array<{ action: string }> = [];
  const userPrisma = makeUserPrisma();

  const prisma = {
    ...userPrisma,
    customFieldDefinition: { findMany: async () => [] },
    student: {
      findFirst: async () => ({
        id: STUDENT_ID,
        reference: "PEL-2026-0099",
        assignedEmployeeId: EMP_B_ID,
        assignedEmployee: { id: EMP_B_ID, firstName: "Hamza", lastName: "Officer" },
      }),
      update: async ({ data }: { data: Record<string, unknown> }) => {
        updatedPayloads.push(data);
        return { id: STUDENT_ID };
      },
      findFirstOrThrow: async () => ({
        id: STUDENT_ID,
        reference: "PEL-2026-0099",
        status: StudentStatus.IN_PROGRESS,
        assignedEmployeeId: EMP_B_ID,
        assignedEmployee: { id: EMP_B_ID, firstName: "Hamza", lastName: "Officer" },
      }),
    },
    auditLog: {
      create: async ({ data }: { data: { action: string } }) => {
        auditLogs.push(data);
        return data;
      },
    },
    $transaction: async <T>(cb: (tx: unknown) => Promise<T>) => cb(prisma),
  } as unknown as PrismaService;

  const service = new StudentsService(
    prisma,
    new AccessScopeService(prisma),
    new ReferenceSequenceService(),
  );
  const empA = makeActor(EMP_A_ID, "employee", [
    "students.view",
    "students.view.all",
    "students.update.all",
    "students.manage",
  ]);

  const updated = await service.update(empA, STUDENT_ID, {
    notes: "Updated phone call note",
    assignedEmployeeId: EMP_B_ID,
  });

  assert.equal(updated.assignedEmployeeId, EMP_B_ID);
  assert.equal(
    "assignedEmployeeId" in updatedPayloads[0],
    false,
    "unchanged assignedEmployeeId must not be overwritten during unrelated edit",
  );
  assert.ok(!auditLogs.some((entry) => entry.action === "student.reassigned"));
});

test("three-employee matrix: students.view.all shows all org students with exact ownership, task assignment/reassignment persists across logins, and RBAC/org boundaries hold", async () => {
  const STUDENT_A_ID = "10000000-0000-4000-8000-000000000001";
  const STUDENT_B_ID = "10000000-0000-4000-8000-000000000002";
  const STUDENT_C_ID = "10000000-0000-4000-8000-000000000003";
  const STUDENT_U_ID = "10000000-0000-4000-8000-000000000004";
  const STUDENT_OTHER_ORG_ID = "10000000-0000-4000-8000-000000000099";

  const studentsDb: Array<Record<string, unknown>> = [
    {
      id: STUDENT_A_ID,
      organizationId: ORG_ID,
      reference: "PEL-2026-0001",
      fullName: "Student A",
      assignedEmployeeId: EMP_A_ID,
      createdByUserId: ADMIN_ID,
      status: StudentStatus.IN_PROGRESS,
      archivedAt: null,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    },
    {
      id: STUDENT_B_ID,
      organizationId: ORG_ID,
      reference: "PEL-2026-0002",
      fullName: "Student B",
      assignedEmployeeId: EMP_B_ID,
      createdByUserId: ADMIN_ID,
      status: StudentStatus.IN_PROGRESS,
      archivedAt: null,
      createdAt: new Date("2026-01-02T00:00:00.000Z"),
    },
    {
      id: STUDENT_C_ID,
      organizationId: ORG_ID,
      reference: "PEL-2026-0003",
      fullName: "Student C",
      assignedEmployeeId: EMP_OUTSIDE_TEAM_ID,
      createdByUserId: ADMIN_ID,
      status: StudentStatus.IN_PROGRESS,
      archivedAt: null,
      createdAt: new Date("2026-01-03T00:00:00.000Z"),
    },
    {
      id: STUDENT_U_ID,
      organizationId: ORG_ID,
      reference: "PEL-2026-0004",
      fullName: "Student Unassigned",
      assignedEmployeeId: null,
      createdByUserId: ADMIN_ID,
      status: StudentStatus.NEW_ENQUIRY,
      archivedAt: null,
      createdAt: new Date("2026-01-04T00:00:00.000Z"),
    },
    {
      id: STUDENT_OTHER_ORG_ID,
      organizationId: OTHER_ORG_ID,
      reference: "EXT-2026-0001",
      fullName: "Other Org Student",
      assignedEmployeeId: CROSS_ORG_ID,
      createdByUserId: CROSS_ORG_ID,
      status: StudentStatus.NEW_ENQUIRY,
      archivedAt: null,
      createdAt: new Date("2026-01-05T00:00:00.000Z"),
    },
  ];

  const tasksDb: Array<Record<string, unknown>> = [];
  const auditLogs: Array<{ action: string; metadata: Record<string, unknown> }> = [];
  const statusHistory: Array<Record<string, unknown>> = [];

  function matchesWhere(row: Record<string, unknown>, where: Record<string, unknown> | undefined): boolean {
    if (!where) return true;
    for (const [key, value] of Object.entries(where)) {
      if (key === "AND" && Array.isArray(value)) {
        if (!value.every((sub) => matchesWhere(row, sub as Record<string, unknown>))) {
          return false;
        }
      } else if (key === "OR" && Array.isArray(value)) {
        if (!value.some((sub) => matchesWhere(row, sub as Record<string, unknown>))) {
          return false;
        }
      } else if (value && typeof value === "object" && !Array.isArray(value)) {
        const cond = value as Record<string, unknown>;
        if ("in" in cond && Array.isArray(cond.in)) {
          if (!cond.in.includes(row[key])) return false;
        }
      } else if (row[key] !== value) {
        return false;
      }
    }
    return true;
  }

  function hydrateUser(id: unknown) {
    const found = USERS.find((user) => user.id === id);
    return found ? { id: found.id, firstName: found.firstName, lastName: found.lastName, email: found.email } : null;
  }

  const userPrisma = makeUserPrisma();
  const prisma = {
    ...userPrisma,
    student: {
      count: async ({ where }: { where: Record<string, unknown> }) =>
        studentsDb.filter((row) => matchesWhere(row, where)).length,
      findMany: async ({ where }: { where: Record<string, unknown> }) =>
        studentsDb
          .filter((row) => matchesWhere(row, where))
          .map((row) => ({ ...row, assignedEmployee: hydrateUser(row.assignedEmployeeId) })),
      findFirst: async ({ where }: { where: Record<string, unknown> }) =>
        studentsDb.find((row) => matchesWhere(row, where)) ?? null,
    },
    task: {
      count: async ({ where }: { where: Record<string, unknown> }) =>
        tasksDb.filter((row) => matchesWhere(row, where)).length,
      findMany: async ({ where }: { where: Record<string, unknown> }) =>
        tasksDb
          .filter((row) => matchesWhere(row, where))
          .map((row) => ({
            ...row,
            assignedEmployee: hydrateUser(row.assignedEmployeeId),
            createdBy: hydrateUser(row.createdByUserId),
          })),
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        const row = tasksDb.find((candidate) => matchesWhere(candidate, where));
        if (!row) return null;
        return {
          ...row,
          assignedEmployee: hydrateUser(row.assignedEmployeeId),
          createdBy: hydrateUser(row.createdByUserId),
        };
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const record = { ...data, id: TASK_ID, archivedAt: null };
        tasksDb.push(record);
        return { id: TASK_ID, title: record.title };
      },
      update: async ({
        where,
        data,
      }: {
        where: { id_organizationId: { id: string; organizationId: string } };
        data: Record<string, unknown>;
      }) => {
        const target = tasksDb.find(
          (row) =>
            row.id === where.id_organizationId.id &&
            row.organizationId === where.id_organizationId.organizationId,
        );
        if (!target) throw new Error("Task not found");
        Object.assign(target, data);
        return { id: target.id };
      },
      findFirstOrThrow: async ({ where }: { where: Record<string, unknown> }) => {
        const row = tasksDb.find((candidate) => matchesWhere(candidate, where));
        if (!row) throw new Error("Task not found");
        return {
          ...row,
          assignedEmployee: hydrateUser(row.assignedEmployeeId),
          createdBy: hydrateUser(row.createdByUserId),
        };
      },
    },
    taskStatusHistory: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        statusHistory.push(data);
        return data;
      },
    },
    auditLog: {
      create: async ({ data }: { data: { action: string; metadata: Record<string, unknown> } }) => {
        auditLogs.push(data);
        return data;
      },
    },
    $transaction: async <T>(arg: ((tx: unknown) => Promise<T>) | Promise<T>[]) => {
      if (typeof arg === "function") return arg(prisma);
      return Promise.all(arg);
    },
  } as unknown as PrismaService;

  const scope = new AccessScopeService(prisma);
  const studentsService = new StudentsService(prisma, scope, new ReferenceSequenceService());
  const tasksService = new TasksService(prisma, scope);

  const empA = makeActor(EMP_A_ID, "employee", [
    "students.view",
    "students.view.all",
    "tasks.view",
    "tasks.view.all",
    "tasks.update.all",
    "tasks.manage",
    "tasks.assign",
  ]);
  const empB = makeActor(EMP_B_ID, "employee", [
    "students.view",
    "students.view.all",
    "tasks.view",
    "tasks.view.all",
    "tasks.manage",
  ]);
  const empC = makeActor(EMP_OUTSIDE_TEAM_ID, "employee", [
    "students.view",
    "students.view.all",
    "tasks.view",
    "tasks.view.all",
    "tasks.manage",
  ]);
  const restrictedEmp = makeActor(EMP_A_ID, "employee", [
    "students.view",
    "students.view.assigned",
  ]);
  const crossOrgActor = makeActor(CROSS_ORG_ID, "employee", [
    "students.view",
    "students.view.all",
    "tasks.view",
    "tasks.view.all",
  ]);

  // 1. All 3 employees with students.view.all see all 4 same-org students with preserved owners, never cross-org.
  for (const viewer of [empA, empB, empC]) {
    const listed = await studentsService.list(viewer, { page: 1, pageSize: 20, sortBy: "createdAt", sortOrder: "asc" });
    assert.equal(listed.pagination.total, 4);
    assert.ok(!listed.data.some((s) => s.id === STUDENT_OTHER_ORG_ID));
    assert.equal(listed.data.find((s) => s.id === STUDENT_A_ID)?.assignedEmployeeId, EMP_A_ID);
    assert.equal(listed.data.find((s) => s.id === STUDENT_B_ID)?.assignedEmployeeId, EMP_B_ID);
    assert.equal(listed.data.find((s) => s.id === STUDENT_C_ID)?.assignedEmployeeId, EMP_OUTSIDE_TEAM_ID);
    assert.equal(listed.data.find((s) => s.id === STUDENT_U_ID)?.assignedEmployeeId, null);
  }

  // Personal dashboard filter returns strictly each employee's own student.
  const onlyA = await studentsService.list(empA, { page: 1, pageSize: 20, assignedEmployeeId: EMP_A_ID, sortBy: "createdAt", sortOrder: "asc" });
  assert.deepEqual(onlyA.data.map((s) => s.id), [STUDENT_A_ID]);
  const onlyB = await studentsService.list(empB, { page: 1, pageSize: 20, assignedEmployeeId: EMP_B_ID, sortBy: "createdAt", sortOrder: "asc" });
  assert.deepEqual(onlyB.data.map((s) => s.id), [STUDENT_B_ID]);
  const onlyC = await studentsService.list(empC, { page: 1, pageSize: 20, assignedEmployeeId: EMP_OUTSIDE_TEAM_ID, sortBy: "createdAt", sortOrder: "asc" });
  assert.deepEqual(onlyC.data.map((s) => s.id), [STUDENT_C_ID]);

  // Restricted visibility (students.view.assigned) & cross-org isolation remain intact.
  const restricted = await studentsService.list(restrictedEmp, { page: 1, pageSize: 20, sortBy: "createdAt", sortOrder: "asc" });
  assert.deepEqual(restricted.data.map((s) => s.id), [STUDENT_A_ID]);
  const otherOrgList = await studentsService.list(crossOrgActor, { page: 1, pageSize: 20, sortBy: "createdAt", sortOrder: "asc" });
  assert.deepEqual(otherOrgList.data.map((s) => s.id), [STUDENT_OTHER_ORG_ID]);

  // 2. Employee A creates task assigned to Employee B (linked to Student C to confirm no inheritance).
  const createdTask = await tasksService.create(empA, {
    title: "Follow up on IELTS",
    category: "Documents",
    dueAt: "2027-02-01",
    studentId: STUDENT_C_ID,
    assignedEmployeeId: EMP_B_ID,
  });
  assert.equal(createdTask.createdByUserId, EMP_A_ID);
  assert.equal(createdTask.assignedEmployeeId, EMP_B_ID);

  // Verify persistence across A, B, C logins and personal task dashboards.
  for (const viewer of [empA, empB, empC]) {
    const allTasks = await tasksService.list(viewer, { view: "open" });
    assert.equal(allTasks.data.length, 1);
    assert.equal(allTasks.data[0].createdByUserId, EMP_A_ID);
    assert.equal(allTasks.data[0].assignedEmployeeId, EMP_B_ID);
  }
  assert.equal((await tasksService.list(empB, { view: "open", assignedEmployeeId: EMP_B_ID })).pagination.total, 1);
  assert.equal((await tasksService.list(empA, { view: "open", assignedEmployeeId: EMP_A_ID })).pagination.total, 0);
  assert.equal((await tasksService.list(empC, { view: "open", assignedEmployeeId: EMP_OUTSIDE_TEAM_ID })).pagination.total, 0);

  // Cross-org user sees zero tasks from ORG_ID.
  assert.equal((await tasksService.list(crossOrgActor, { view: "open" })).pagination.total, 0);

  // Employee C without tasks.assign cannot unassign Employee B's task.
  await assert.rejects(
    () => tasksService.update(empC, TASK_ID, { assignedEmployeeId: null }),
    ForbiddenException,
  );

  // 3. Reassign task from Employee B to Employee C; verify creator preserved, dashboards update, and history logs it.
  const reassigned = await tasksService.update(empA, TASK_ID, {
    assignedEmployeeId: EMP_OUTSIDE_TEAM_ID,
  });
  assert.equal(reassigned.createdByUserId, EMP_A_ID);
  assert.equal(reassigned.assignedEmployeeId, EMP_OUTSIDE_TEAM_ID);

  assert.equal((await tasksService.list(empB, { view: "open", assignedEmployeeId: EMP_B_ID })).pagination.total, 0);
  assert.equal((await tasksService.list(empC, { view: "open", assignedEmployeeId: EMP_OUTSIDE_TEAM_ID })).pagination.total, 1);
  assert.equal((await tasksService.list(empA, { view: "open", assignedEmployeeId: EMP_A_ID })).pagination.total, 0);

  const reassignmentEvent = auditLogs.find((entry) => entry.action === "task.reassigned");
  assert.ok(reassignmentEvent);
  assert.equal(reassignmentEvent.metadata.previousAssigneeId, EMP_B_ID);
  assert.equal(reassignmentEvent.metadata.newAssigneeId, EMP_OUTSIDE_TEAM_ID);
  assert.ok(statusHistory.some((entry) => String(entry.note).includes("Hamza Officer") && String(entry.note).includes("Zain Peer")));
});

test("GET /employees/assignable is registered before :employeeId and allows tasks.assign without employees.view", () => {
  const guard = new PermissionsGuard(new Reflector());
  const makeContext = (handler: (...args: unknown[]) => unknown, permissions: string[]) =>
    ({
      getHandler: () => handler,
      getClass: () => EmployeesController,
      switchToHttp: () => ({
        getRequest: () => ({ user: { permissions } }),
      }),
    }) as unknown as ExecutionContext;

  const protoKeys = Object.getOwnPropertyNames(EmployeesController.prototype);
  const assignableIndex = protoKeys.indexOf("listAssignable");
  const findOneIndex = protoKeys.indexOf("findOne");
  assert.ok(assignableIndex !== -1 && findOneIndex !== -1);
  assert.ok(assignableIndex < findOneIndex, "assignable route must precede :employeeId");
  assert.equal(
    Reflect.getMetadata(PATH_METADATA, EmployeesController.prototype.listAssignable),
    "assignable",
  );

  assert.equal(
    guard.canActivate(
      makeContext(EmployeesController.prototype.listAssignable, ["tasks.assign"]),
    ),
    true,
  );
  assert.throws(
    () =>
      guard.canActivate(
        makeContext(EmployeesController.prototype.list, ["tasks.assign"]),
      ),
    ForbiddenException,
  );
});
