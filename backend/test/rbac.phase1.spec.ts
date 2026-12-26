import assert from "node:assert/strict";
import { test } from "node:test";
import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AuthService } from "../src/auth/auth.service";
import { ALLOW_PASSWORD_CHANGE_PENDING_KEY } from "../src/auth/decorators/allow-password-change-pending.decorator";
import { AuthenticationGuard } from "../src/auth/guards/authentication.guard";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import { hashPassword, verifyPassword } from "../src/auth/password-hasher";
import {
  PERMISSION_CATALOG,
  SYSTEM_ROLE_DEFINITIONS,
} from "../src/auth/rbac-catalog";
import { AccessScopeService } from "../src/auth/access-scope.service";
import { ReferenceSequenceService } from "../src/common/reference-sequence.service";
import { EmployeesService } from "../src/employees/employees.service";
import { SetTemporaryPasswordDto } from "../src/employees/dto/set-temporary-password.dto";
import { UpdateEmployeeRolesDto } from "../src/employees/dto/update-employee-roles.dto";
import { UpdateEmployeeStatusDto } from "../src/employees/dto/update-employee-status.dto";
import { PrismaService } from "../src/prisma/prisma.service";
import { StudentsService } from "../src/students/students.service";
import { ListStudentsQueryDto } from "../src/students/dto/list-students-query.dto";
import { UserStatus } from "../src/generated/prisma/client";

const organizationId = "5a941e88-9a02-430a-b257-84af84b5257f";
const actorId = "143ca303-67a4-4f4f-91e8-47d1e4d8793c";
const employeeId = "ab89d8ce-66d5-4db4-b33c-50be0ddb225f";
const sessionId = "98c3f161-47af-4f42-8a7b-8dd1f1246125";

function actor(
  roleKey: "admin" | "manager" | "employee",
  permissions: string[],
): AuthenticatedUser {
  return {
    id: actorId,
    organizationId,
    email: `${roleKey}@example.com`,
    firstName: "Phase",
    lastName: "One",
    phone: null,
    managerId: null,
    mustChangePassword: false,
    roles: [{ id: "role-id", key: roleKey, name: roleKey }],
    permissions,
    sessionId,
  };
}

function employeeRecord() {
  return {
    id: employeeId,
    organizationId,
    email: "employee@example.com",
    firstName: "Team",
    lastName: "Member",
    phone: null,
    jobTitle: null,
    department: null,
    joiningDate: null,
    managerId: actorId,
    mustChangePassword: true,
    status: "ACTIVE",
    deactivatedAt: null,
    lastLoginAt: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    userRoles: [],
  };
}

test("system role catalog preserves admin, manager, and employee permission boundaries", () => {
  const definitions = new Map(
    SYSTEM_ROLE_DEFINITIONS.map((definition) => [
      definition.key,
      definition.permissionKeys,
    ]),
  );
  const adminPermissions = definitions.get("admin") ?? [];
  const managerPermissions = definitions.get("manager") ?? [];
  const employeePermissions = definitions.get("employee") ?? [];

  assert.deepEqual(
    adminPermissions,
    PERMISSION_CATALOG.map(({ key }) => key),
  );
  assert.ok(managerPermissions.includes("students.view.team"));
  assert.ok(!managerPermissions.includes("students.view.all"));
  assert.ok(employeePermissions.includes("students.view.assigned"));
  assert.ok(!employeePermissions.includes("students.view.team"));
});

test("manager employee lookup is restricted to reporting team subtree", async () => {
  let query: unknown;
  const prisma = {
    user: {
      findMany: async (args: unknown) => {
        query = args;
        return [
          { id: actorId, managerId: null, userRoles: [] },
          { id: employeeId, managerId: actorId, userRoles: [] },
        ];
      },
    },
  } as unknown as PrismaService;
  const manager = actor("manager", ["employees.view", "employees.view.team"]);

  await new EmployeesService(prisma, new AccessScopeService(prisma)).list(
    manager,
  );

  assert.deepEqual((query as { where: unknown }).where, {
    organizationId,
    id: { in: [actorId, employeeId] },
  });
});

test("role assignment rejects permissions the actor does not hold", async () => {
  const prisma = {
    user: {
      findFirst: async () => ({
        id: employeeId,
        status: "ACTIVE",
        userRoles: [],
      }),
    },
    role: {
      findMany: async () => [
        {
          id: "custom-role-id",
          key: "custom",
          rolePermissions: [{ permission: { key: "students.view.all" } }],
        },
      ],
    },
  } as unknown as PrismaService;
  const manager = actor("manager", ["roles.manage", "employees.manage"]);

  await assert.rejects(
    new EmployeesService(prisma, new AccessScopeService(prisma)).updateRoles(
      manager,
      employeeId,
      {
        roleIds: ["e37e5dd5-3e2f-4d36-9153-f9ec4054164f"],
      } as UpdateEmployeeRolesDto,
    ),
    (error: unknown) =>
      error instanceof ForbiddenException && error.getStatus() === 403,
  );
});

test("administrator accounts cannot be deactivated by non-administrators", async () => {
  const prisma = {
    user: {
      findFirst: async () => ({
        id: employeeId,
        status: "ACTIVE",
        userRoles: [{ role: { key: "admin" } }],
      }),
    },
  } as unknown as PrismaService;
  const manager = actor("manager", ["employees.manage"]);

  await assert.rejects(
    new EmployeesService(prisma, new AccessScopeService(prisma)).updateStatus(
      manager,
      employeeId,
      {
        status: "DEACTIVATED",
      } as UpdateEmployeeStatusDto,
    ),
    (error: unknown) =>
      error instanceof ForbiddenException && error.getStatus() === 403,
  );
});

test("removing the final active administrator role is rejected", async () => {
  const prisma = {
    user: {
      findFirst: async () => ({
        id: employeeId,
        status: "ACTIVE",
        userRoles: [{ role: { key: "admin" } }],
      }),
    },
    $transaction: async (
      callback: (transaction: {
        userRole: { count: () => Promise<number> };
      }) => unknown,
    ) =>
      callback({
        userRole: { count: async () => 0 },
      }),
  } as unknown as PrismaService;

  await assert.rejects(
    new EmployeesService(prisma, new AccessScopeService(prisma)).updateRoles(
      actor("admin", []),
      employeeId,
      {
        roleIds: [],
      } as UpdateEmployeeRolesDto,
    ),
    (error: unknown) =>
      error instanceof BadRequestException && error.getStatus() === 400,
  );
});

test("temporary password setup forces a password change and revokes sessions", async () => {
  const currentPasswordHash = await hashPassword("current-password");
  let updateData: Record<string, unknown> | undefined;
  let revokedWhere: Record<string, unknown> | undefined;
  const transaction = {
    user: {
      update: async ({ data }: { data: Record<string, unknown> }) => {
        updateData = data;
        return { id: employeeId };
      },
      findFirstOrThrow: async () => employeeRecord(),
    },
    authSession: {
      updateMany: async ({ where }: { where: Record<string, unknown> }) => {
        revokedWhere = where;
        return { count: 1 };
      },
    },
    auditLog: {
      create: async () => ({}),
    },
  };
  const prisma = {
    user: {
      findFirst: async () => ({
        id: employeeId,
        passwordHash: currentPasswordHash,
        userRoles: [],
      }),
    },
    $transaction: async (callback: (tx: typeof transaction) => unknown) =>
      callback(transaction),
  } as unknown as PrismaService;

  const response = await new EmployeesService(
    prisma,
    new AccessScopeService(prisma),
  ).setTemporaryPassword(actor("admin", []), employeeId, {
    temporaryPassword: "temporary-password",
  } as SetTemporaryPasswordDto);

  assert.equal(updateData?.mustChangePassword, true);
  assert.equal(
    await verifyPassword(
      updateData?.passwordHash as string,
      "temporary-password",
    ),
    true,
  );
  assert.equal(revokedWhere?.userId, employeeId);
  assert.equal(revokedWhere?.organizationId, organizationId);
  assert.equal(response.mustChangePassword, true);
});

test("manager and employee student scopes restrict team and assigned records", async () => {
  let managerWhere: unknown;
  const managerPrisma = {
    user: {
      findMany: async () => [
        { id: actorId, managerId: null },
        { id: employeeId, managerId: actorId },
      ],
    },
    student: {
      count: async ({ where }: { where: unknown }) => {
        managerWhere = where;
        return 0;
      },
      findMany: async () => [],
    },
  } as unknown as PrismaService;
  await new StudentsService(
    managerPrisma,
    new AccessScopeService(managerPrisma),
    new ReferenceSequenceService(),
  ).list(actor("manager", ["students.view", "students.view.team"]), {
    page: 1,
    pageSize: 20,
  } as ListStudentsQueryDto);

  assert.deepEqual(managerWhere, {
    AND: [
      { organizationId, archivedAt: null },
      {
        OR: [
          { assignedEmployeeId: { in: [actorId, employeeId] } },
          { createdByUserId: { in: [actorId, employeeId] } },
        ],
      },
    ],
  });

  let employeeWhere: unknown;
  const employeePrisma = {
    student: {
      count: async ({ where }: { where: unknown }) => {
        employeeWhere = where;
        return 0;
      },
      findMany: async () => [],
    },
  } as unknown as PrismaService;
  await new StudentsService(
    employeePrisma,
    new AccessScopeService(employeePrisma),
    new ReferenceSequenceService(),
  ).list(actor("employee", ["students.view", "students.view.assigned"]), {
    page: 1,
    pageSize: 20,
  } as ListStudentsQueryDto);

  assert.deepEqual(employeeWhere, {
    AND: [
      { organizationId, archivedAt: null },
      { assignedEmployeeId: actorId },
    ],
  });
});

test("account activation replaces a temporary password and activates the account", async () => {
  const temporaryHash = await hashPassword("temporary-password");
  let updateData: Record<string, unknown> | undefined;
  const transaction = {
    user: {
      update: async ({ data }: { data: Record<string, unknown> }) => {
        updateData = data;
        return { id: employeeId };
      },
    },
    authSession: {
      updateMany: async () => ({ count: 1 }),
      create: async () => ({ id: sessionId }),
    },
    auditLog: {
      create: async () => ({}),
    },
  };
  const prisma = {
    organization: {
      findUnique: async () => ({
        id: organizationId,
        status: "ACTIVE",
        deactivatedAt: null,
      }),
    },
    user: {
      findFirst: async () => ({
        id: employeeId,
        organizationId,
        email: "employee@example.com",
        firstName: "Team",
        lastName: "Member",
        phone: null,
        managerId: null,
        mustChangePassword: false,
        passwordHash: temporaryHash,
        status: "INVITED",
        deactivatedAt: null,
      }),
    },
    userRole: {
      findMany: async () => [],
    },
    $transaction: async (callback: (tx: typeof transaction) => unknown) =>
      callback(transaction),
  } as unknown as PrismaService;
  const service = new AuthService(
    prisma,
    { signAsync: async () => "access-token" } as never,
    { getOrThrow: () => 900 } as never,
  );

  const response = await service.activateAccount({
    organizationSlug: "example",
    email: "employee@example.com",
    temporaryPassword: "temporary-password",
    newPassword: "new-secure-password",
  });

  assert.equal(updateData?.status, UserStatus.ACTIVE);
  assert.equal(updateData?.mustChangePassword, false);
  assert.equal(
    await verifyPassword(
      updateData?.passwordHash as string,
      "new-secure-password",
    ),
    true,
  );
  assert.equal(response.accessToken, "access-token");
});

test("forced password change clears the pending flag and keeps the current session", async () => {
  const currentHash = await hashPassword("temporary-password");
  let updateData: Record<string, unknown> | undefined;
  let revokeWhere: Record<string, unknown> | undefined;
  const transaction = {
    user: {
      update: async ({ data }: { data: Record<string, unknown> }) => {
        updateData = data;
        return { id: employeeId };
      },
    },
    authSession: {
      updateMany: async ({ where }: { where: Record<string, unknown> }) => {
        revokeWhere = where;
        return { count: 1 };
      },
    },
    auditLog: {
      create: async () => ({}),
    },
  };
  const prisma = {
    user: {
      findFirst: async () => ({
        id: employeeId,
        passwordHash: currentHash,
      }),
    },
    $transaction: async (callback: (tx: typeof transaction) => unknown) =>
      callback(transaction),
  } as unknown as PrismaService;
  const forcedUser = actor("employee", []);
  forcedUser.mustChangePassword = true;

  const response = await new AuthService(
    prisma,
    {} as never,
    {} as never,
  ).changePassword(forcedUser, {
    currentPassword: "temporary-password",
    newPassword: "new-secure-password",
  });

  assert.deepEqual(response, { success: true });
  assert.equal(updateData?.mustChangePassword, false);
  assert.equal(
    await verifyPassword(
      updateData?.passwordHash as string,
      "new-secure-password",
    ),
    true,
  );
  assert.deepEqual((revokeWhere?.id as { not: string }).not, sessionId);
});

test("authentication guard allows only password-change endpoints while a change is pending", async () => {
  const session = {
    id: sessionId,
    user: {
      id: employeeId,
      organizationId,
      email: "employee@example.com",
      firstName: "Team",
      lastName: "Member",
      phone: null,
      managerId: null,
      mustChangePassword: true,
    },
  };
  const prisma = {
    authSession: {
      findFirst: async () => session,
    },
    userRole: {
      findMany: async () => [],
    },
  } as unknown as PrismaService;
  const jwtService = {
    verifyAsync: async () => ({
      sub: employeeId,
      organizationId,
      jti: sessionId,
    }),
  };
  const config = { getOrThrow: () => "test-secret" };
  const request = {
    headers: { authorization: "Bearer valid-token" },
  } as never;
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
  } as never;

  const blockedGuard = new AuthenticationGuard(
    jwtService as never,
    config as never,
    prisma,
    {
      getAllAndOverride: () => false,
    } as unknown as Reflector,
  );
  await assert.rejects(
    blockedGuard.canActivate(context),
    (error: unknown) =>
      error instanceof ForbiddenException && error.getStatus() === 403,
  );

  const allowedGuard = new AuthenticationGuard(
    jwtService as never,
    config as never,
    prisma,
    {
      getAllAndOverride: (key: string) =>
        key === ALLOW_PASSWORD_CHANGE_PENDING_KEY,
    } as unknown as Reflector,
  );
  assert.equal(await allowedGuard.canActivate(context), true);
});
