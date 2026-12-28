import assert from "node:assert/strict";
import test from "node:test";
import { AccessScopeService } from "../src/auth/access-scope.service";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import {
  SYSTEM_ROLE_DEFINITIONS,
  SYSTEM_ROLE_KEYS,
} from "../src/auth/rbac-catalog";
import { ApplicationsService } from "../src/applications/applications.service";
import { ReferenceSequenceService } from "../src/common/reference-sequence.service";
import { PrismaService } from "../src/prisma/prisma.service";

const orgId = "11111111-1111-4111-8111-111111111111";
const adminId = "22222222-2222-4222-8222-222222222222";
const studentId = "33333333-3333-4333-8333-333333333333";
const appId = "44444444-4444-4444-8444-444444444444";

const adminActor: AuthenticatedUser = {
  id: adminId,
  organizationId: orgId,
  email: "admin@pel.test",
  firstName: "Admin",
  lastName: "User",
  phone: null,
  roles: [{ id: "role-admin", key: SYSTEM_ROLE_KEYS.ADMIN, name: "Administrator" }],
  permissions: SYSTEM_ROLE_DEFINITIONS.find((r) => r.key === SYSTEM_ROLE_KEYS.ADMIN)!
    .permissionKeys.slice(),
  sessionId: "55555555-5555-4555-8555-555555555555",
};

const employeeActor: AuthenticatedUser = {
  id: "66666666-6666-4666-8666-666666666666",
  organizationId: orgId,
  email: "employee@pel.test",
  firstName: "Staff",
  lastName: "Member",
  phone: null,
  roles: [{ id: "role-emp", key: SYSTEM_ROLE_KEYS.EMPLOYEE, name: "Employee" }],
  permissions: SYSTEM_ROLE_DEFINITIONS.find((r) => r.key === SYSTEM_ROLE_KEYS.EMPLOYEE)!
    .permissionKeys.slice(),
  sessionId: "77777777-7777-4777-8777-777777777777",
};

function assertCompatibleApplicationSelect(select: Record<string, unknown>, context: string) {
  const count = select._count as { select: { documents: unknown; tasks: unknown } };
  assert.ok(count?.select, `${context} must include _count.select`);
  assert.equal(
    count.select.documents,
    true,
    `${context} must not filter _count.documents by unmigrated Document.archivedAt`,
  );
  assert.deepEqual(
    count.select.tasks,
    { where: { archivedAt: null } },
    `${context} must keep active-only Task.archivedAt filter`,
  );
}

test("ApplicationsService list, findOne, create, and update avoid unmigrated Document.archivedAt in _count", async () => {
  const capturedSelects: { op: string; select: Record<string, unknown> }[] = [];
  const capturedListWheres: Record<string, unknown>[] = [];
  const sampleApp = {
    id: appId,
    organizationId: orgId,
    reference: "APP-2026-0001",
    studentId,
    status: "Draft",
    assignedEmployeeId: adminId,
  };

  const prisma = {
    application: {
      count: async ({ where }: { where: Record<string, unknown> }) => {
        capturedListWheres.push(where);
        return 1;
      },
      findMany: async ({ select }: { select: Record<string, unknown> }) => {
        capturedSelects.push({ op: "list", select });
        return [sampleApp];
      },
      findFirst: async ({ select }: { select: Record<string, unknown> }) => {
        if (select._count) {
          capturedSelects.push({ op: "findOne", select });
        }
        return sampleApp;
      },
      findFirstOrThrow: async ({ select }: { select: Record<string, unknown> }) => {
        capturedSelects.push({ op: "findFirstOrThrow", select });
        return sampleApp;
      },
      create: async () => ({ id: appId, reference: "APP-2026-0001" }),
      update: async () => ({ id: appId }),
    },
    applicationStatusHistory: { create: async () => ({}) },
    student: {
      findFirst: async () => ({ id: studentId, assignedEmployeeId: adminId }),
    },
    user: {
      findFirst: async () => ({ id: adminId }),
    },
    auditLog: { create: async () => ({}) },
    $transaction: async <T>(arg: Promise<T>[] | ((tx: unknown) => Promise<T>)) =>
      Array.isArray(arg) ? Promise.all(arg) : arg(prisma),
  } as unknown as PrismaService;

  const service = new ApplicationsService(
    prisma,
    new AccessScopeService(prisma),
    { next: async () => "APP-2026-0001" } as unknown as ReferenceSequenceService,
  );

  // List as Admin and Employee (preserving orgId, archivedAt: null, and assigned scope)
  await service.list(adminActor, {});
  await service.list(employeeActor, {});
  await service.findOne(adminActor, appId);
  await service.create(adminActor, {
    studentId,
    country: "United Kingdom",
    university: "University of Leeds",
    program: "MSc CS",
    intake: "September 2027",
  });
  await service.update(adminActor, appId, { status: "Submitted" });

  assert.equal(capturedSelects.length, 5);
  for (const entry of capturedSelects) {
    assertCompatibleApplicationSelect(entry.select, `ApplicationsService.${entry.op}`);
  }

  // Verify org isolation + Application archivedAt: null + Employee assigned scope
  const adminAnd = capturedListWheres[0].AND as Record<string, unknown>[];
  assert.deepEqual(adminAnd[0], { organizationId: orgId, archivedAt: null });

  const empAnd = capturedListWheres[1].AND as Record<string, unknown>[];
  assert.deepEqual(empAnd[0], { organizationId: orgId, archivedAt: null });
  assert.deepEqual(empAnd[1], { assignedEmployeeId: employeeActor.id });
});
