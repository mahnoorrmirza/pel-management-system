import assert from "node:assert/strict";
import test from "node:test";
import { AccessScopeService } from "../src/auth/access-scope.service";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import {
  SYSTEM_ROLE_DEFINITIONS,
  SYSTEM_ROLE_KEYS,
} from "../src/auth/rbac-catalog";
import { ApplicationsService } from "../src/applications/applications.service";
import { isMissingDocumentArchiveColumnError } from "../src/common/prisma-schema-compat";
import { ReferenceSequenceService } from "../src/common/reference-sequence.service";
import { Prisma, PrismaClient, VisaStatus } from "../src/generated/prisma/client";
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

test("ApplicationsService list supports filtering, search, pagination, sorting, and addUpdate without Document.archivedAt", async () => {
  let capturedWhere: Record<string, unknown> | undefined;
  let capturedSkip: number | undefined;
  let capturedTake: number | undefined;
  let capturedOrderBy: unknown;
  let capturedSelect: Record<string, unknown> | undefined;
  let capturedAddUpdateSelect: Record<string, unknown> | undefined;
  let capturedCreateStudentWhere: Record<string, unknown> | undefined;
  let createdDeadlines: unknown;
  let createdHistory: unknown;

  const sampleApp = {
    id: appId,
    organizationId: orgId,
    reference: "APP-2026-0002",
    studentId,
    status: "Submitted",
    assignedEmployeeId: adminId,
  };

  const prisma = {
    application: {
      count: async ({ where }: { where: Record<string, unknown> }) => {
        capturedWhere = where;
        return 31;
      },
      findMany: async ({
        select,
        skip,
        take,
        orderBy,
      }: {
        select: Record<string, unknown>;
        skip: number;
        take: number;
        orderBy: unknown;
      }) => {
        capturedSelect = select;
        capturedSkip = skip;
        capturedTake = take;
        capturedOrderBy = orderBy;
        return [sampleApp];
      },
      findFirst: async () => sampleApp,
      findFirstOrThrow: async ({ select }: { select: Record<string, unknown> }) => {
        capturedAddUpdateSelect = select;
        return sampleApp;
      },
      create: async () => ({ id: appId, reference: "APP-2026-0002" }),
    },
    applicationStatusHistory: {
      create: async (args: unknown) => {
        createdHistory = args;
        return {};
      },
    },
    applicationDeadline: {
      createMany: async (args: unknown) => {
        createdDeadlines = args;
        return { count: 1 };
      },
    },
    applicationUpdate: { create: async () => ({}) },
    student: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        capturedCreateStudentWhere = where;
        return { id: studentId, assignedEmployeeId: adminId };
      },
    },
    user: { findFirst: async () => ({ id: adminId }) },
    auditLog: { create: async () => ({}) },
    $transaction: async <T>(arg: Promise<T>[] | ((tx: unknown) => Promise<T>)) =>
      Array.isArray(arg) ? Promise.all(arg) : arg(prisma),
  } as unknown as PrismaService;

  const service = new ApplicationsService(
    prisma,
    new AccessScopeService(prisma),
    { next: async () => "APP-2026-0002" } as unknown as ReferenceSequenceService,
  );

  const listResult = await service.list(adminActor, {
    search: "  Leeds ",
    status: "Submitted",
    visaStatus: VisaStatus.SUBMITTED,
    country: "United Kingdom",
    intake: "September 2027",
    studentId,
    assignedEmployeeId: adminId,
    page: 2,
    pageSize: 15,
    sortBy: "submissionDate",
    sortOrder: "asc",
  });

  assert.equal(listResult.data.length, 1);
  assert.deepEqual(listResult.pagination, {
    page: 2,
    pageSize: 15,
    total: 31,
    totalPages: 3,
  });
  assert.equal(capturedSkip, 15);
  assert.equal(capturedTake, 15);
  assert.deepEqual(capturedOrderBy, [{ submissionDate: "asc" }, { id: "desc" }]);
  assertCompatibleApplicationSelect(capturedSelect!, "ApplicationsService.list(filtered)");

  const andClauses = capturedWhere!.AND as Record<string, unknown>[];
  assert.deepEqual(andClauses[0], { organizationId: orgId, archivedAt: null });
  assert.ok(andClauses.some((c) => c.status === "Submitted"));
  assert.ok(andClauses.some((c) => c.visaStatus === VisaStatus.SUBMITTED));
  assert.ok(andClauses.some((c) => c.country === "United Kingdom"));
  assert.ok(andClauses.some((c) => c.intake === "September 2027"));
  assert.ok(andClauses.some((c) => c.studentId === studentId));
  assert.ok(andClauses.some((c) => c.assignedEmployeeId === adminId));
  assert.ok(andClauses.some((c) => Array.isArray(c.OR)));

  await service.create(adminActor, {
    studentId,
    country: "United Kingdom",
    university: "University of Leeds",
    program: "MSc CS",
    intake: "September 2027",
    deadlines: [{ label: "Deposit", dueDate: "2027-06-01" }],
  });
  assert.equal(capturedCreateStudentWhere?.archivedAt, null);
  assert.equal(capturedCreateStudentWhere?.organizationId, orgId);
  assert.ok(createdHistory);
  assert.ok(createdDeadlines);

  await service.addUpdate(adminActor, appId, { text: "CAS requested." });
  assertCompatibleApplicationSelect(capturedAddUpdateSelect!, "ApplicationsService.addUpdate");
});

test("Prisma 7.10.1 compiled SQL for ApplicationsService never references Document.archivedAt", async () => {
  const executedSql: string[] = [];
  const makeAdapter = () => ({
    provider: "mysql" as const,
    adapterName: "capture-mock",
    async queryRaw(query: { sql: string }) {
      executedSql.push(query.sql);
      if (/SELECT COUNT\(\*\) AS `_count\$_all`/i.test(query.sql)) {
        return { columnNames: ["_count$_all"], columnTypes: [0], rows: [[0]] };
      }
      return { columnNames: [], columnTypes: [], rows: [] };
    },
    async executeRaw(query: { sql: string }) {
      executedSql.push(query.sql);
      return 0;
    },
    async startTransaction() {
      const tx = makeAdapter();
      return { ...tx, options: { usePhantomQuery: false }, async commit() {}, async rollback() {} };
    },
    async dispose() {},
  });

  const prisma = new PrismaClient({
    adapter: {
      provider: "mysql",
      adapterName: "capture-mock",
      connect: async () => makeAdapter(),
    } as never,
  }) as unknown as PrismaService;

  const service = new ApplicationsService(
    prisma,
    new AccessScopeService(prisma),
    { next: async () => "APP-2026-0003" } as unknown as ReferenceSequenceService,
  );

  try {
    await service.list(adminActor, {
      page: 1,
      pageSize: 15,
      search: "Leeds",
      status: "Submitted",
      visaStatus: VisaStatus.SUBMITTED,
    });
    const findOneResult = await service.findOne(adminActor, appId).catch(() => null);
    assert.equal(findOneResult, null);
  } finally {
    await (prisma as unknown as PrismaClient).$disconnect();
  }

  const combined = executedSql.join("\n");
  assert.doesNotMatch(combined, /`Document`\.`archivedAt`|`Document`\.`archivedByUserId`/);
  assert.match(combined, /`Application`\.`archivedAt` IS NULL/);
  assert.match(combined, /`Task`\.`archivedAt` IS NULL/);
  assert.match(combined, /FROM `Document` WHERE 1=1/);
});

test("isMissingDocumentArchiveColumnError only matches Document (or unqualified) archive columns", () => {
  const docErr = new Prisma.PrismaClientKnownRequestError(
    "The column `Document.archivedAt` does not exist in the current database.",
    { code: "P2022", clientVersion: "7.10.1", meta: { column: "Document.archivedAt" } },
  );
  const bareErr = new Prisma.PrismaClientKnownRequestError(
    "The column `archivedAt` does not exist in the current database.",
    { code: "P2022", clientVersion: "7.10.1", meta: { column: "archivedAt" } },
  );
  const appErr = new Prisma.PrismaClientKnownRequestError(
    "The column `Application.archivedAt` does not exist in the current database.",
    { code: "P2022", clientVersion: "7.10.1", meta: { column: "Application.archivedAt" } },
  );
  const taskErr = new Prisma.PrismaClientKnownRequestError(
    "The column `Task.archivedAt` does not exist in the current database.",
    { code: "P2022", clientVersion: "7.10.1", meta: { column: "Task.archivedAt" } },
  );
  const studentErr = new Prisma.PrismaClientKnownRequestError(
    "The column `Student.archivedAt` does not exist in the current database.",
    { code: "P2022", clientVersion: "7.10.1", meta: { column: "Student.archivedAt" } },
  );

  assert.equal(isMissingDocumentArchiveColumnError(docErr), true);
  assert.equal(isMissingDocumentArchiveColumnError(bareErr), true);
  assert.equal(isMissingDocumentArchiveColumnError(appErr), false);
  assert.equal(isMissingDocumentArchiveColumnError(taskErr), false);
  assert.equal(isMissingDocumentArchiveColumnError(studentErr), false);
  assert.equal(
    isMissingDocumentArchiveColumnError(new Error("Unknown column 'Application.archivedAt' in 'where clause'")),
    false,
  );
  assert.equal(
    isMissingDocumentArchiveColumnError(new Error("Unknown column 'Document.archivedAt' in 'where clause'")),
    true,
  );
});
