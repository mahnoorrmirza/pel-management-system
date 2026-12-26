import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { Prisma } from "../src/generated/prisma/client";
import * as argon2 from "argon2";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import { REQUIRED_PERMISSIONS_KEY } from "../src/auth/decorators/require-permissions.decorator";
import { PrismaService } from "../src/prisma/prisma.service";
import { CreateEmployeeDto } from "../src/employees/dto/create-employee.dto";
import { UpdateEmployeeProfileDto } from "../src/employees/dto/update-employee-profile.dto";
import { UpdateEmployeeRolesDto } from "../src/employees/dto/update-employee-roles.dto";
import { EmployeesController } from "../src/employees/employees.controller";
import { EmployeesService } from "../src/employees/employees.service";
import { UpdateEmployeeStatusDto } from "../src/employees/dto/update-employee-status.dto";

const organizationId = "5a941e88-9a02-430a-b257-84af84b5257f";
const actorId = "143ca303-67a4-4f4f-91e8-47d1e4d8793c";
const employeeId = "ab89d8ce-66d5-4db4-b33c-50be0ddb225f";

const actor: AuthenticatedUser = {
  id: actorId,
  organizationId,
  email: "admin@example.com",
  firstName: "Admin",
  lastName: "User",
  phone: null,
  roles: [],
  permissions: ["employees.manage"],
  sessionId: "98c3f161-47af-4f42-8a7b-8dd1f1246125",
};

const employeeRecord = {
  id: employeeId,
  organizationId,
  email: "new@example.com",
  firstName: "New",
  lastName: "Employee",
  phone: null,
  status: "INVITED",
  deactivatedAt: null,
  lastLoginAt: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  userRoles: [],
};

test("employee creation stores an Argon2id hash and never returns it", async () => {
  let storedPasswordHash = "";
  const transaction = {
    user: {
      create: async ({ data }: { data: { passwordHash: string } }) => {
        storedPasswordHash = data.passwordHash;
        return { id: employeeId, organizationId };
      },
      findFirstOrThrow: async () => employeeRecord,
    },
    auditLog: {
      create: async () => ({}),
    },
  };
  const prisma = {
    $transaction: async (callback: (tx: typeof transaction) => unknown) =>
      callback(transaction),
  } as unknown as PrismaService;
  const service = new EmployeesService(prisma);

  const response = await service.create(actor, {
    email: "new@example.com",
    password: "a-secure-employee-password",
    firstName: "New",
    lastName: "Employee",
  } as CreateEmployeeDto);

  assert.match(storedPasswordHash, /^\$argon2id\$/);
  assert.equal(
    await argon2.verify(storedPasswordHash, "a-secure-employee-password"),
    true,
  );
  assert.equal(response.email, "new@example.com");
  assert.equal(response.status, "INVITED");
  assert.equal("passwordHash" in response, false);
});

test("deactivating an employee revokes their sessions in the same organization", async () => {
  const revokedSessions: unknown[] = [];
  let auditAction = "";
  const transaction = {
    user: {
      update: async () => ({ id: employeeId }),
      findFirstOrThrow: async () => ({
        ...employeeRecord,
        status: "DEACTIVATED",
        deactivatedAt: new Date(),
      }),
    },
    authSession: {
      updateMany: async (args: unknown) => {
        revokedSessions.push(args);
        return { count: 1 };
      },
    },
    auditLog: {
      create: async ({ data }: { data: { action: string } }) => {
        auditAction = data.action;
        return {};
      },
    },
  };
  const prisma = {
    user: {
      findFirst: async () => ({ id: employeeId, status: "ACTIVE" }),
    },
    $transaction: async (callback: (tx: typeof transaction) => unknown) =>
      callback(transaction),
  } as unknown as PrismaService;
  const service = new EmployeesService(prisma);

  const response = await service.updateStatus(actor, employeeId, {
    status: "DEACTIVATED",
  } as UpdateEmployeeStatusDto);

  assert.equal(response.status, "DEACTIVATED");
  assert.equal(revokedSessions.length, 1);
  const revocation = revokedSessions[0] as {
    where: {
      userId: string;
      organizationId: string;
      revokedAt: null;
    };
    data: { revokedAt: Date };
  };
  assert.equal(revocation.where.userId, employeeId);
  assert.equal(revocation.where.organizationId, organizationId);
  assert.equal(revocation.where.revokedAt, null);
  assert.ok(revocation.data.revokedAt instanceof Date);
  assert.equal(auditAction, "employee.deactivated");
});

test("activating an employee clears deactivation without creating a session", async () => {
  let savedStatus = "";
  const transaction = {
    user: {
      update: async ({ data }: { data: { status: string } }) => {
        savedStatus = data.status;
        return { id: employeeId };
      },
      findFirstOrThrow: async () => ({
        ...employeeRecord,
        status: "ACTIVE",
      }),
    },
    authSession: {
      updateMany: async () => {
        throw new Error("Activating an employee must not revoke sessions");
      },
    },
    auditLog: {
      create: async () => ({}),
    },
  };
  const prisma = {
    user: {
      findFirst: async () => ({ id: employeeId, status: "DEACTIVATED" }),
    },
    $transaction: async (callback: (tx: typeof transaction) => unknown) =>
      callback(transaction),
  } as unknown as PrismaService;
  const service = new EmployeesService(prisma);

  const response = await service.updateStatus(actor, employeeId, {
    status: "ACTIVE",
  } as UpdateEmployeeStatusDto);

  assert.equal(savedStatus, "ACTIVE");
  assert.equal(response.status, "ACTIVE");
});

test("employee profile lookup scopes the query to the requested organization", async () => {
  let where: unknown;
  const prisma = {
    user: {
      findFirst: async (args: unknown) => {
        where = args;
        return null;
      },
    },
  } as unknown as PrismaService;
  const service = new EmployeesService(prisma);

  await assert.rejects(
    service.findOne(organizationId, employeeId),
    (error: unknown) =>
      error instanceof NotFoundException && error.getStatus() === 404,
  );
  assert.deepEqual(where, {
    where: { id: employeeId, organizationId },
    select: {
      id: true,
      organizationId: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      jobTitle: true,
      department: true,
      joiningDate: true,
      managerId: true,
      mustChangePassword: true,
      status: true,
      deactivatedAt: true,
      lastLoginAt: true,
      createdAt: true,
      updatedAt: true,
      userRoles: {
        select: {
          role: { select: { id: true, key: true, name: true } },
        },
      },
    },
  });
});

test("employee profile update changes persisted fields and audits without exposing secrets or changing roles", async () => {
  const updatedFields: string[] = [];
  let auditData: Record<string, unknown> | undefined;
  let accountQuery: unknown;
  let updateQuery: unknown;
  const updatedRecord = {
    ...employeeRecord,
    email: "updated@example.com",
    firstName: "Updated",
    phone: "Not provided (sample)",
  };
  const transaction = {
    user: {
      update: async (args: unknown) => {
        updateQuery = args;
        const data = (args as { data: Record<string, unknown> }).data;
        updatedFields.push(...Object.keys(data));
        return { id: employeeId };
      },
      findFirstOrThrow: async () => ({
        ...updatedRecord,
        passwordHash: "never-return-this",
        authSessions: [{ id: "never-return-session" }],
      }),
    },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        auditData = data;
        return {};
      },
    },
  };
  const prisma = {
    user: {
      findFirst: async (args: unknown) => {
        accountQuery = args;
        return { id: employeeId, userRoles: [{ role: { key: "employee" } }] };
      },
    },
    $transaction: async (callback: (tx: typeof transaction) => unknown) =>
      callback(transaction),
  } as unknown as PrismaService;
  const service = new EmployeesService(prisma);

  const response = await service.updateProfile(
    actor,
    employeeId,
    plainToInstance(UpdateEmployeeProfileDto, {
      email: " UPDATED@EXAMPLE.COM ",
      firstName: " Updated ",
      phone: "Not provided (sample)",
    }),
  );

  assert.deepEqual(accountQuery, {
    where: { id: employeeId, organizationId },
    select: {
      id: true,
      userRoles: {
        where: { organizationId },
        select: { role: { select: { key: true } } },
      },
    },
  });
  assert.deepEqual((updateQuery as { where: unknown }).where, {
    id_organizationId: { id: employeeId, organizationId },
  });
  assert.deepEqual((updateQuery as { data: unknown }).data, {
    email: "updated@example.com",
    firstName: "Updated",
    phone: "Not provided (sample)",
  });
  assert.equal(response.email, "updated@example.com");
  assert.equal(response.firstName, "Updated");
  assert.equal("passwordHash" in response, false);
  assert.equal("authSessions" in response, false);
  assert.deepEqual(updatedFields, ["email", "firstName", "phone"]);
  assert.deepEqual(auditData, {
    organizationId,
    actorUserId: actorId,
    action: "employee.profile_updated",
    entityType: "User",
    entityId: employeeId,
    metadata: { updatedFields: ["email", "firstName", "phone"] },
  });
});

test("employee profile update rejects empty payloads and invalid DTO fields", async () => {
  const service = new EmployeesService({} as PrismaService);
  await assert.rejects(
    service.updateProfile(actor, employeeId, {} as UpdateEmployeeProfileDto),
    (error: unknown) =>
      error instanceof BadRequestException && error.getStatus() === 400,
  );

  const invalidDto = plainToInstance(UpdateEmployeeProfileDto, {
    email: "not-an-email",
    firstName: "   ",
    roleIds: ["not-allowed"],
  });
  const errors = await validate(invalidDto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  assert.ok(errors.some(({ property }) => property === "email"));
  assert.ok(errors.some(({ property }) => property === "firstName"));
  assert.ok(errors.some(({ property }) => property === "roleIds"));

  const normalizedDto = plainToInstance(UpdateEmployeeProfileDto, {
    email: " ADMIN@EXAMPLE.COM ",
    firstName: " Amina ",
    phone: " ",
  });
  assert.equal(normalizedDto.email, "admin@example.com");
  assert.equal(normalizedDto.firstName, "Amina");
  assert.equal(normalizedDto.phone, "");
});

test("employee profile update maps duplicate email constraint errors to conflict", async () => {
  const prismaError = new Prisma.PrismaClientKnownRequestError(
    "Unique constraint failed",
    {
      code: "P2002",
      clientVersion: "test",
      meta: { target: ["organizationId", "email"] },
    },
  );
  const transaction = {
    user: {
      update: async () => {
        throw prismaError;
      },
    },
  };
  const prisma = {
    user: {
      findFirst: async () => ({ id: employeeId, userRoles: [] }),
    },
    $transaction: async (callback: (tx: typeof transaction) => unknown) =>
      callback(transaction),
  } as unknown as PrismaService;
  const service = new EmployeesService(prisma);

  await assert.rejects(
    service.updateProfile(actor, employeeId, {
      email: "duplicate@example.com",
    } as UpdateEmployeeProfileDto),
    (error: unknown) =>
      error instanceof ConflictException && error.getStatus() === 409,
  );
});

test("employees.manage is required and non-admin actors cannot edit administrator profiles", async () => {
  const protectedAdminPrisma = {
    user: {
      findFirst: async () => ({
        id: employeeId,
        userRoles: [{ role: { key: "admin" } }],
      }),
    },
  } as unknown as PrismaService;
  const service = new EmployeesService(protectedAdminPrisma);

  await assert.rejects(
    service.updateProfile(actor, employeeId, {
      firstName: "Changed",
    } as UpdateEmployeeProfileDto),
    (error: unknown) =>
      error instanceof ForbiddenException && error.getStatus() === 403,
  );

  assert.deepEqual(
    Reflect.getMetadata(
      REQUIRED_PERMISSIONS_KEY,
      EmployeesController.prototype.updateProfile,
    ),
    ["employees.manage"],
  );
});

test("creating a Manager account accepts MySQL UUIDv1 roleIds, rejects non-UUIDs, and persists the assigned role", async () => {
  const managerRoleUuidV1 = "d7b3a120-f214-11f0-9a3b-0242ac120002";
  const employeeRoleUuidV4 = "6f16d62e-f98d-4f3b-b3e7-98b4478fb1d9";

  const validCreateDto = plainToInstance(CreateEmployeeDto, {
    firstName: "Amina",
    lastName: "Tariq",
    email: "amina.manager@example.com",
    password: "StrongTempPassword!2026",
    roleIds: [managerRoleUuidV1],
  });
  const validCreateErrors = await validate(validCreateDto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  assert.equal(validCreateErrors.length, 0);

  const validBothVersionsDto = plainToInstance(UpdateEmployeeRolesDto, {
    roleIds: [managerRoleUuidV1, employeeRoleUuidV4],
  });
  assert.equal((await validate(validBothVersionsDto)).length, 0);

  const invalidRoleNameDto = plainToInstance(CreateEmployeeDto, {
    firstName: "Amina",
    lastName: "Tariq",
    email: "amina.manager@example.com",
    password: "StrongTempPassword!2026",
    roleIds: ["Manager"],
  });
  const invalidErrors = await validate(invalidRoleNameDto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  assert.ok(invalidErrors.some(({ property }) => property === "roleIds"));

  let persistedRoleRows: Array<{ organizationId: string; userId: string; roleId: string }> = [];
  const createdUserId = "a4a12345-f214-11f0-9a3b-0242ac120099";
  const transaction = {
    user: {
      create: async () => ({ id: createdUserId, organizationId: actor.organizationId }),
      findUniqueOrThrow: async () => ({
        id: createdUserId,
        organizationId: actor.organizationId,
        email: "amina.manager@example.com",
        firstName: "Amina",
        lastName: "Tariq",
        phone: null,
        jobTitle: null,
        department: null,
        joiningDate: null,
        managerId: null,
        mustChangePassword: true,
        status: "INVITED",
        deactivatedAt: null,
        lastLoginAt: null,
        createdAt: new Date("2026-12-26T00:00:00.000Z"),
        updatedAt: new Date("2026-12-26T00:00:00.000Z"),
        userRoles: [
          { role: { id: managerRoleUuidV1, key: "manager", name: "Manager" } },
        ],
      }),
    },
    userRole: {
      createMany: async ({
        data,
      }: {
        data: Array<{ organizationId: string; userId: string; roleId: string }>;
      }) => {
        persistedRoleRows = data;
        return { count: data.length };
      },
    },
    auditLog: { create: async () => ({}) },
  };
  const prisma = {
    role: {
      findMany: async () => [
        {
          id: managerRoleUuidV1,
          key: "manager",
          rolePermissions: [{ permission: { key: "students.view.team" } }],
        },
      ],
    },
    $transaction: async (callback: (tx: typeof transaction) => unknown) =>
      callback(transaction),
  } as unknown as PrismaService;

  const adminActor: AuthenticatedUser = {
    ...actor,
    roles: [{ id: "admin-role-id", key: "admin", name: "Administrator" }],
    permissions: ["employees.manage", "roles.manage", "students.view.team"],
  };
  const created = await new EmployeesService(prisma).create(adminActor, validCreateDto);

  assert.deepEqual(persistedRoleRows, [
    {
      organizationId: actor.organizationId,
      userId: createdUserId,
      roleId: managerRoleUuidV1,
    },
  ]);
  assert.deepEqual(created.roles, [
    { id: managerRoleUuidV1, key: "manager", name: "Manager" },
  ]);
});

