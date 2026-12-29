import assert from "node:assert/strict";
import { test } from "node:test";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { StudentStatus } from "../src/generated/prisma/client";
import { AccessScopeService } from "../src/auth/access-scope.service";
import { AuthenticationGuard } from "../src/auth/guards/authentication.guard";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import { DashboardController } from "../src/dashboard/dashboard.controller";
import { DashboardService } from "../src/dashboard/dashboard.service";
import { PrismaService } from "../src/prisma/prisma.service";

const organizationId = "5a941e88-9a02-430a-b257-84af84b5257f";
const actorId = "143ca303-67a4-4f4f-91e8-47d1e4d8793c";
const reportId = "243ca303-67a4-4f4f-91e8-47d1e4d8793c";

const managerUser: AuthenticatedUser = {
  id: actorId,
  organizationId,
  email: "viewer@example.test",
  firstName: "Example",
  lastName: "Viewer",
  phone: null,
  roles: [{ id: "role-id", key: "manager", name: "Manager" }],
  permissions: [
    "students.view",
    "students.view.team",
    "leads.view",
    "leads.view.team",
    "applications.view",
    "applications.view.team",
    "tasks.view",
    "tasks.view.team",
    "activity.view.team",
  ],
  sessionId: "c26840bd-c296-4b19-8061-d5c64c995007",
};

function createService(prisma: Partial<PrismaService>): DashboardService {
  const client = prisma as PrismaService;
  return new DashboardService(client, new AccessScopeService(client));
}

test("dashboard summary controller requires authentication", () => {
  const guards = Reflect.getMetadata(GUARDS_METADATA, DashboardController);
  assert.ok(guards.includes(AuthenticationGuard));
});

test("dashboard summary scopes metrics, breakdown, deadlines, tasks, and activity to team subtree", async () => {
  let studentQuery: unknown;
  let activityQuery: unknown;
  let leadQuery: unknown;
  const service = createService({
    user: {
      findMany: async () => [
        { id: actorId, managerId: null },
        { id: reportId, managerId: actorId },
      ],
    } as never,
    student: {
      groupBy: async (query: unknown) => {
        studentQuery = query;
        return [
          { status: StudentStatus.NEW_ENQUIRY, _count: { _all: 2 } },
          { status: StudentStatus.VISA_APPROVED, _count: { _all: 1 } },
          { status: StudentStatus.IN_PROGRESS, _count: { _all: 3 } },
        ];
      },
    } as never,
    lead: {
      count: async (query: unknown) => {
        leadQuery = query;
        return 4;
      },
    } as never,
    application: {
      groupBy: async () => [
        { status: "Draft", _count: { _all: 2 } },
        { status: "Submitted", _count: { _all: 3 } },
      ],
      count: async () => 5,
    } as never,
    applicationDeadline: {
      findMany: async () => [
        {
          id: "dl-1",
          label: "Submission",
          dueDate: new Date("2026-12-30T00:00:00.000Z"),
          application: {
            id: "app-1",
            reference: "APP-2026-0001",
            university: "University of Leeds",
            program: "MSc Finance",
            status: "Draft",
            student: { fullName: "Ayesha Khan" },
          },
        },
      ],
    } as never,
    task: {
      count: async () => 1,
      findMany: async () => [
        {
          id: "task-1",
          title: "Follow up on transcript",
          category: "Follow-up",
          priority: "High",
          status: "Pending",
          dueAt: new Date("2026-12-20T00:00:00.000Z"),
          student: { fullName: "Ayesha Khan" },
          lead: null,
          application: null,
        },
      ],
    } as never,
    auditLog: {
      findMany: async (query: unknown) => {
        activityQuery = query;
        return [
          {
            id: "activity-id",
            action: "student.created",
            entityType: "Student",
            entityId: "student-id",
            createdAt: new Date("2026-12-01T10:00:00.000Z"),
            actor: { firstName: "Example", lastName: "Viewer" },
          },
        ];
      },
    } as never,
  });

  const summary = await service.getSummary(managerUser);

  assert.deepEqual(studentQuery, {
    by: ["status"],
    where: {
      organizationId,
      archivedAt: null,
      OR: [
        { assignedEmployeeId: { in: [actorId, reportId] } },
        { createdByUserId: { in: [actorId, reportId] } },
      ],
    },
    _count: { _all: true },
  });
  assert.equal(
    (leadQuery as { where: { organizationId: string } }).where.organizationId,
    organizationId,
  );
  assert.deepEqual(
    (activityQuery as { where: { actorUserId: { in: string[] } } }).where
      .actorUserId,
    { in: [actorId, reportId] },
  );
  assert.deepEqual(summary.metrics, {
    totalStudents: { status: "available", value: 6 },
    activeApplications: { status: "available", value: 5 },
    newEnquiries: { status: "available", value: 4 },
    visaApproved: { status: "available", value: 5 },
  });
  assert.deepEqual(summary.applicationOverview, {
    status: "available",
    total: 5,
    breakdown: [
      { status: "Submitted", count: 3 },
      { status: "Draft", count: 2 },
    ],
  });
  assert.equal(summary.upcomingDeadlines.status, "available");
  assert.equal(summary.upcomingDeadlines.items.length, 1);
  assert.equal(summary.tasksDue.status, "available");
  assert.equal(summary.tasksDue.items.length, 1);
  assert.deepEqual(summary.recentActivity.activities, [
    {
      id: "activity-id",
      person: "Example Viewer",
      action: "registered a student",
      subject: "Student",
      entityType: "Student",
      entityId: "student-id",
      occurredAt: "2026-12-01T10:00:00.000Z",
      tone: "green",
    },
  ]);
});

test("employee dashboard metrics and activity are restricted to assigned records and self activity", async () => {
  let studentQuery: unknown;
  let activityQuery: unknown;
  const employee: AuthenticatedUser = {
    ...managerUser,
    roles: [{ id: "role-id", key: "employee", name: "Employee" }],
    permissions: ["students.view", "students.view.assigned", "activity.view.self"],
  };
  const service = createService({
    student: {
      groupBy: async (query: unknown) => {
        studentQuery = query;
        return [];
      },
      findMany: async () => [],
    } as never,
    lead: { findMany: async () => [] } as never,
    application: { findMany: async () => [] } as never,
    task: { findMany: async () => [] } as never,
    auditLog: {
      findMany: async (query: unknown) => {
        activityQuery = query;
        return [];
      },
    } as never,
  });

  const summary = await service.getSummary(employee);

  assert.deepEqual(studentQuery, {
    by: ["status"],
    where: { organizationId, archivedAt: null, assignedEmployeeId: actorId },
    _count: { _all: true },
  });
  assert.deepEqual(
    (activityQuery as { where: { OR: unknown[] } }).where.OR,
    [{ actorUserId: actorId }],
  );
  assert.equal(summary.metrics.activeApplications.status, "not_authorized");
  assert.equal(summary.applicationOverview.status, "not_authorized");
  assert.equal(summary.upcomingDeadlines.status, "not_authorized");
  assert.equal(summary.tasksDue.status, "not_authorized");
});

test("dashboard does not query modules without permissions", async () => {
  let queryCount = 0;
  const service = createService({
    student: {
      groupBy: async () => {
        queryCount += 1;
        return [];
      },
    } as never,
    auditLog: {
      findMany: async () => {
        queryCount += 1;
        return [];
      },
    } as never,
  });
  const noPermissions: AuthenticatedUser = { ...managerUser, permissions: [] };

  const summary = await service.getSummary(noPermissions);

  assert.equal(queryCount, 0);
  assert.equal(summary.metrics.totalStudents.status, "not_authorized");
  assert.equal(summary.recentActivity.status, "not_authorized");
  assert.deepEqual(summary.recentActivity.activities, []);
});

test("unexpected database errors remain visible", async () => {
  const databaseError = new Error("database unavailable");
  const service = createService({
    user: {
      findMany: async () => [{ id: actorId, managerId: null }],
    } as never,
    student: {
      groupBy: async () => {
        throw databaseError;
      },
    } as never,
    lead: { count: async () => 0 } as never,
    application: { groupBy: async () => [], count: async () => 0 } as never,
    applicationDeadline: { findMany: async () => [] } as never,
    task: { count: async () => 0, findMany: async () => [] } as never,
    auditLog: { findMany: async () => [] } as never,
  });

  await assert.rejects(service.getSummary(managerUser), databaseError);
});
