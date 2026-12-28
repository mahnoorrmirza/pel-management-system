import assert from "node:assert/strict";
import test from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { AccessScopeService } from "../src/auth/access-scope.service";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import {
  SYSTEM_ROLE_DEFINITIONS,
  SYSTEM_ROLE_KEYS,
} from "../src/auth/rbac-catalog";
import { ArchiveService } from "../src/archive/archive.service";
import { ApplicationsService } from "../src/applications/applications.service";
import { ReferenceSequenceService } from "../src/common/reference-sequence.service";
import { ExportsService } from "../src/exports/exports.service";
import { LeadsService } from "../src/leads/leads.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { ReportsService } from "../src/reports/reports.service";
import { DocumentStorageService } from "../src/storage/document-storage.service";
import { StudentsService } from "../src/students/students.service";
import { TasksService } from "../src/tasks/tasks.service";

const orgId = "11111111-1111-4111-8111-111111111111";

const adminActor: AuthenticatedUser = {
  id: "22222222-2222-4222-8222-222222222222",
  organizationId: orgId,
  email: "admin@pel.test",
  firstName: "Admin",
  lastName: "User",
  phone: null,
  roles: [{ id: "role-admin", key: SYSTEM_ROLE_KEYS.ADMIN, name: "Administrator" }],
  permissions: SYSTEM_ROLE_DEFINITIONS.find((r) => r.key === SYSTEM_ROLE_KEYS.ADMIN)!
    .permissionKeys.slice(),
  sessionId: "33333333-3333-4333-8333-333333333333",
};

const managerActor: AuthenticatedUser = {
  id: "44444444-4444-4444-8444-444444444444",
  organizationId: orgId,
  email: "manager@pel.test",
  firstName: "Manager",
  lastName: "User",
  phone: null,
  roles: [{ id: "role-manager", key: SYSTEM_ROLE_KEYS.MANAGER, name: "Manager" }],
  permissions: SYSTEM_ROLE_DEFINITIONS.find((r) => r.key === SYSTEM_ROLE_KEYS.MANAGER)!
    .permissionKeys.slice(),
  sessionId: "55555555-5555-4555-8555-555555555555",
};

const employeeActor: AuthenticatedUser = {
  id: "66666666-6666-4666-8666-666666666666",
  organizationId: orgId,
  email: "employee@pel.test",
  firstName: "Employee",
  lastName: "User",
  phone: null,
  roles: [{ id: "role-employee", key: SYSTEM_ROLE_KEYS.EMPLOYEE, name: "Employee" }],
  permissions: SYSTEM_ROLE_DEFINITIONS.find((r) => r.key === SYSTEM_ROLE_KEYS.EMPLOYEE)!
    .permissionKeys.slice(),
  sessionId: "77777777-7777-4777-8777-777777777777",
};

test("active list queries exclude archived records for students, leads, applications, and tasks", async () => {
  const captured: Record<string, unknown> = {};
  const prisma = {
    student: {
      count: async ({ where }: { where: unknown }) => {
        captured.student = where;
        return 0;
      },
      findMany: async () => [],
    },
    lead: {
      count: async ({ where }: { where: unknown }) => {
        captured.lead = where;
        return 0;
      },
      findMany: async () => [],
    },
    application: {
      count: async ({ where }: { where: unknown }) => {
        captured.application = where;
        return 0;
      },
      findMany: async () => [],
    },
    task: {
      count: async ({ where }: { where: unknown }) => {
        captured.task = where;
        return 0;
      },
      findMany: async () => [],
    },
    $transaction: async <T>(ops: Promise<T>[]) => Promise.all(ops),
  } as unknown as PrismaService;

  const scope = new AccessScopeService(prisma);
  const seq = new ReferenceSequenceService();

  await new StudentsService(prisma, scope, seq).list(adminActor, {
    page: 1,
    pageSize: 20,
    sortBy: "createdAt",
    sortOrder: "desc",
  });
  await new LeadsService(prisma, scope, seq).list(adminActor, {});
  await new ApplicationsService(prisma, scope, seq).list(adminActor, {});
  await new TasksService(prisma, scope).list(adminActor, {});

  for (const key of ["student", "lead", "application", "task"] as const) {
    const where = captured[key] as { AND: Record<string, unknown>[] };
    assert.ok(Array.isArray(where.AND), `${key} query must use AND array`);
    assert.equal(
      where.AND[0].archivedAt,
      null,
      `${key} list must exclude archived records by default`,
    );
    assert.equal(where.AND[0].organizationId, orgId);
  }
});

test("archive listing queries only archived records within organization scope", async () => {
  const captured: Record<string, { organizationId: string; archivedAt: unknown }> = {};
  const prisma = {
    student: {
      count: async () => 1,
      findMany: async ({ where }: { where: { organizationId: string; archivedAt: unknown } }) => {
        captured.student = where;
        return [
          {
            id: "stu-arch-1",
            reference: "STU-009",
            fullName: "Archived Student",
            intendedDestination: "UK",
            archivedAt: new Date("2026-12-20T00:00:00.000Z"),
            archivedByUserId: adminActor.id,
          },
        ];
      },
    },
    lead: {
      count: async () => 0,
      findMany: async ({ where }: { where: { organizationId: string; archivedAt: unknown } }) => {
        captured.lead = where;
        return [];
      },
    },
    application: {
      count: async () => 0,
      findMany: async ({ where }: { where: { organizationId: string; archivedAt: unknown } }) => {
        captured.application = where;
        return [];
      },
    },
    task: {
      count: async () => 0,
      findMany: async ({ where }: { where: { organizationId: string; archivedAt: unknown } }) => {
        captured.task = where;
        return [];
      },
    },
    document: {
      count: async () => 0,
      findMany: async ({ where }: { where: { organizationId: string; archivedAt: unknown } }) => {
        captured.document = where;
        return [];
      },
    },
    user: {
      findMany: async () => [
        { id: adminActor.id, firstName: "Admin", lastName: "User", email: adminActor.email },
      ],
    },
  } as unknown as PrismaService;

  const storage = { delete: async () => {} } as unknown as DocumentStorageService;
  const service = new ArchiveService(prisma, new AccessScopeService(prisma), storage);
  const res = await service.listArchived(adminActor, {});

  assert.equal(res.data.length, 1);
  assert.equal(res.data[0].id, "stu-arch-1");
  assert.equal(res.data[0].archivedByName, "Admin User");
  for (const key of ["student", "lead", "application", "task", "document"] as const) {
    assert.equal(captured[key].organizationId, orgId);
    assert.deepEqual(captured[key].archivedAt, { not: null });
  }
});

test("employee role has no leads permissions while admin and manager retain access", async () => {
  const empDef = SYSTEM_ROLE_DEFINITIONS.find((r) => r.key === SYSTEM_ROLE_KEYS.EMPLOYEE)!;
  const mgrDef = SYSTEM_ROLE_DEFINITIONS.find((r) => r.key === SYSTEM_ROLE_KEYS.MANAGER)!;
  const admDef = SYSTEM_ROLE_DEFINITIONS.find((r) => r.key === SYSTEM_ROLE_KEYS.ADMIN)!;

  assert.deepEqual(
    empDef.permissionKeys.filter((k) => k.startsWith("leads.")),
    [],
  );
  assert.ok(mgrDef.permissionKeys.includes("leads.view"));
  assert.ok(mgrDef.permissionKeys.includes("leads.view.team"));
  assert.ok(mgrDef.permissionKeys.includes("leads.manage"));
  assert.ok(mgrDef.permissionKeys.includes("leads.convert"));
  assert.ok(admDef.permissionKeys.includes("leads.view.all"));

  const scope = new AccessScopeService({} as PrismaService);
  assert.equal(scope.resolveScope(employeeActor, "leads", "view"), "none");
  assert.equal(scope.resolveScope(employeeActor, "leads", "update"), "none");
  assert.equal(scope.resolveScope(managerActor, "leads", "view"), "team");
  assert.equal(scope.resolveScope(adminActor, "leads", "view"), "all");

  await assert.rejects(
    () => scope.buildRecordWhere(employeeActor, "leads", "view"),
    ForbiddenException,
  );
});

test("exports exclude archived records for all exportable modules", async () => {
  const captured: Record<string, { archivedAt: unknown }> = {};
  const prisma = {
    student: {
      findMany: async ({ where }: { where: { archivedAt: unknown } }) => {
        captured.students = where;
        return [];
      },
    },
    lead: {
      findMany: async ({ where }: { where: { archivedAt: unknown } }) => {
        captured.leads = where;
        return [];
      },
    },
    application: {
      findMany: async ({ where }: { where: { archivedAt: unknown } }) => {
        captured.applications = where;
        return [];
      },
    },
    task: {
      findMany: async ({ where }: { where: { archivedAt: unknown } }) => {
        captured.tasks = where;
        return [];
      },
    },
    auditLog: { create: async () => ({}) },
  } as unknown as PrismaService;

  const scope = new AccessScopeService(prisma);
  const exportsService = new ExportsService(
    prisma,
    scope,
    new ReportsService(prisma, scope),
  );

  for (const mod of ["students", "leads", "applications", "tasks"] as const) {
    await exportsService.generateExport(adminActor, mod, "csv");
    assert.equal(captured[mod].archivedAt, null, `${mod} export must exclude archived records`);
  }
});
