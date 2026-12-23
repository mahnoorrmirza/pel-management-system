import assert from "node:assert/strict";
import { test } from "node:test";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { Prisma, StudentStatus } from "../src/generated/prisma/client";
import { AuthenticationGuard } from "../src/auth/guards/authentication.guard";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import { DashboardController } from "../src/dashboard/dashboard.controller";
import { DashboardService } from "../src/dashboard/dashboard.service";
import { PrismaService } from "../src/prisma/prisma.service";

const organizationId = "5a941e88-9a02-430a-b257-84af84b5257f";
const actorId = "143ca303-67a4-4f4f-91e8-47d1e4d8793c";

const studentViewer: AuthenticatedUser = {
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
    "employees.view",
    "employees.view.team",
  ],
  sessionId: "c26840bd-c296-4b19-8061-d5c64c995007",
};

function createService(prisma: Partial<PrismaService>): DashboardService {
  return new DashboardService(prisma as PrismaService);
}

test("dashboard summary controller requires authentication", () => {
  const guards = Reflect.getMetadata(GUARDS_METADATA, DashboardController);
  assert.ok(guards.includes(AuthenticationGuard));
});

test("dashboard summary scopes metrics and activity to the authenticated organization", async () => {
  let studentQuery: unknown;
  let activityQuery: unknown;
  const service = createService({
    student: {
      groupBy: async (query: unknown) => {
        studentQuery = query;
        return [
          { status: StudentStatus.NEW_ENQUIRY, _count: { _all: 2 } },
          { status: StudentStatus.VISA_APPROVED, _count: { _all: 1 } },
          { status: StudentStatus.IN_PROGRESS, _count: { _all: 3 } },
        ];
      },
      findMany: async () => [{ id: "student-id" }],
    } as never,
    user: {
      findMany: async () => [{ id: actorId }],
    } as never,
    auditLog: {
      findMany: async (query: unknown) => {
        activityQuery = query;
        return [
          {
            id: "activity-id",
            action: "student.created",
            createdAt: new Date("2026-12-01T10:00:00.000Z"),
            actor: { firstName: "Example", lastName: "Viewer" },
          },
        ];
      },
    } as never,
  });

  const summary = await service.getSummary(studentViewer);

  assert.deepEqual(studentQuery, {
    by: ["status"],
    where: {
      organizationId,
      OR: [
        { assignedEmployeeId: actorId },
        {
          assignedEmployee: {
            is: { managerId: actorId },
          },
        },
      ],
    },
    _count: { _all: true },
  });
  assert.equal(
    (activityQuery as { where: { organizationId: string } }).where
      .organizationId,
    organizationId,
  );
  assert.deepEqual(summary.metrics, {
    totalStudents: { status: "available", value: 6 },
    activeApplications: { status: "not_connected", value: null },
    newEnquiries: { status: "available", value: 2 },
    visaApproved: { status: "available", value: 1 },
  });
  assert.deepEqual(summary.applicationOverview, { status: "not_connected" });
  assert.deepEqual(summary.recentActivity.activities, [
    {
      id: "activity-id",
      person: "Example Viewer",
      action: "created a student record",
      subject: "Student record",
      occurredAt: "2026-12-01T10:00:00.000Z",
      tone: "green",
    },
  ]);
});

test("student metrics are marked not connected when the student table is absent", async () => {
  const missingTableError = new Prisma.PrismaClientKnownRequestError(
    "The table does not exist",
    { code: "P2021", clientVersion: "test" },
  );
  const service = createService({
    student: {
      groupBy: async () => {
        throw missingTableError;
      },
      findMany: async () => [],
    } as never,
    user: {
      findMany: async () => [{ id: actorId }],
    } as never,
    auditLog: { findMany: async () => [] } as never,
  });

  const summary = await service.getSummary(studentViewer);

  assert.deepEqual(summary.metrics.totalStudents, {
    status: "not_connected",
    value: null,
  });
  assert.deepEqual(summary.metrics.newEnquiries, {
    status: "not_connected",
    value: null,
  });
  assert.deepEqual(summary.metrics.visaApproved, {
    status: "not_connected",
    value: null,
  });
});

test("student counts are not queried without students.view permission", async () => {
  let studentQueryCount = 0;
  let activityQuery: unknown;
  const service = createService({
    student: {
      groupBy: async () => {
        studentQueryCount += 1;
        return [];
      },
      findMany: async () => [],
    } as never,
    user: {
      findMany: async () => [{ id: actorId }],
    } as never,
    auditLog: {
      findMany: async (query: unknown) => {
        activityQuery = query;
        return [];
      },
    } as never,
  });

  test("employee dashboard metrics and activity are restricted to assigned students", async () => {
    let studentQuery: unknown;
    let activityQuery: unknown;
    const employee = {
      ...studentViewer,
      roles: [{ id: "role-id", key: "employee", name: "Employee" }],
      permissions: ["students.view", "students.view.assigned"],
    };
    const service = createService({
      student: {
        groupBy: async (query: unknown) => {
          studentQuery = query;
          return [];
        },
        findMany: async () => [{ id: "assigned-student-id" }],
      } as never,
      auditLog: {
        findMany: async (query: unknown) => {
          activityQuery = query;
          return [];
        },
      } as never,
    });

    await service.getSummary(employee);

    assert.deepEqual(studentQuery, {
      by: ["status"],
      where: {
        organizationId,
        assignedEmployeeId: actorId,
      },
      _count: { _all: true },
    });
    assert.deepEqual(
      (activityQuery as { where: { OR: unknown[] } }).where.OR,
      [
        {
          entityType: "Student",
          action: { in: ["student.created", "student.updated"] },
          entityId: { in: ["assigned-student-id"] },
        },
      ],
    );
  });
  const employeeViewer = {
    ...studentViewer,
    permissions: ["employees.view", "employees.view.team"],
  };

  const summary = await service.getSummary(employeeViewer);

  assert.equal(studentQueryCount, 0);
  assert.deepEqual(summary.metrics.totalStudents, {
    status: "not_authorized",
    value: null,
  });
  const where = (activityQuery as { where: { OR: unknown[] } }).where;
  assert.deepEqual(where.OR, [
    {
      entityType: "User",
      action: {
        in: [
          "employee.created",
          "employee.profile_updated",
          "employee.activated",
          "employee.deactivated",
        ],
      },
      entityId: { in: [actorId] },
    },
  ]);
  assert.equal(summary.recentActivity.status, "available");
  assert.deepEqual(summary.recentActivity.activities, []);
});

test("dashboard does not query audit events without a supported view permission", async () => {
  let auditQueryCount = 0;
  const service = createService({
    student: { groupBy: async () => [] } as never,
    auditLog: {
      findMany: async () => {
        auditQueryCount += 1;
        return [];
      },
    } as never,
  });
  const noPermissions = { ...studentViewer, permissions: [] };

  const summary = await service.getSummary(noPermissions);

  assert.equal(auditQueryCount, 0);
  assert.equal(summary.recentActivity.status, "not_authorized");
  assert.deepEqual(summary.recentActivity.activities, []);
});

test("unexpected database errors remain visible", async () => {
  const databaseError = new Error("database unavailable");
  const service = createService({
    student: {
      groupBy: async () => {
        throw databaseError;
      },
      findMany: async () => [],
    } as never,
    user: {
      findMany: async () => [{ id: actorId }],
    } as never,
    auditLog: { findMany: async () => [] } as never,
  });

  await assert.rejects(service.getSummary(studentViewer), databaseError);
});
