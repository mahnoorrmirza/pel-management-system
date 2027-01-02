import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BadRequestException,
  type ExecutionContext,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import { REQUIRED_PERMISSIONS_KEY } from "../src/auth/decorators/require-permissions.decorator";
import { PermissionsGuard } from "../src/auth/guards/permissions.guard";
import { AccessScopeService } from "../src/auth/access-scope.service";
import { stripForbiddenEmployeePermissions } from "../src/auth/rbac-catalog";
import { RolesService } from "../src/roles/roles.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { EmployeesController } from "../src/employees/employees.controller";
import { EmployeesService } from "../src/employees/employees.service";

const orgId = "5a941e88-9a02-430a-b257-84af84b5257f";
const otherOrgId = "9f111e88-9a02-430a-b257-84af84b5257f";
const employeeId = "143ca303-67a4-4f4f-91e8-47d1e4d8793c";
const colleagueId = "ab89d8ce-66d5-4db4-b33c-50be0ddb225f";
const managerId = "cc89d8ce-66d5-4db4-b33c-50be0ddb225f";

const employeeActor: AuthenticatedUser = {
  id: employeeId,
  organizationId: orgId,
  email: "employee@pakeurolinks.test",
  firstName: "Sara",
  lastName: "Ali",
  phone: "+92 300 1111111",
  roles: [{ id: "role-emp", key: "employee", name: "Employee" }],
  permissions: ["students.view", "applications.view", "tasks.view"],
  sessionId: "98c3f161-47af-4f42-8a7b-8dd1f1246125",
};

const VALID_PNG_DATA_URL = "data:image/png;base64,iVBORw0KGgo=";
const VALID_JPEG_DATA_URL = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
const VALID_WEBP_DATA_URL = "data:image/webp;base64,UklGRh4AAABXRUJQ";

function createService(prismaMock: unknown) {
  return new EmployeesService(
    prismaMock as PrismaService,
    {} as AccessScopeService,
  );
}

test("directory routes are registered before :employeeId and require no admin permissions", () => {
  const reflector = new Reflector();
  const listDirMeta = reflector.get<string[] | undefined>(
    REQUIRED_PERMISSIONS_KEY,
    EmployeesController.prototype.listDirectory,
  );
  const findDirMeta = reflector.get<string[] | undefined>(
    REQUIRED_PERMISSIONS_KEY,
    EmployeesController.prototype.findDirectoryProfile,
  );

  assert.equal(listDirMeta, undefined);
  assert.equal(findDirMeta, undefined);

  const listDirPath = Reflect.getMetadata(
    "path",
    EmployeesController.prototype.listDirectory,
  );
  const findDirPath = Reflect.getMetadata(
    "path",
    EmployeesController.prototype.findDirectoryProfile,
  );
  assert.equal(listDirPath, "directory");
  assert.equal(findDirPath, "directory/:employeeId");

  const protoKeys = Object.getOwnPropertyNames(EmployeesController.prototype);
  assert.ok(protoKeys.indexOf("listDirectory") < protoKeys.indexOf("findOne"));
  assert.ok(
    protoKeys.indexOf("findDirectoryProfile") < protoKeys.indexOf("findOne"),
  );
});

test("PermissionsGuard allows employees on directory endpoints and blocks all employee mutation/admin routes", () => {
  const guard = new PermissionsGuard(new Reflector());
  const makeContext = (handler: (...args: never[]) => unknown) =>
    ({
      getHandler: () => handler,
      getClass: () => EmployeesController,
      switchToHttp: () => ({
        getRequest: () => ({ user: employeeActor }),
      }),
    }) as unknown as ExecutionContext;

  assert.equal(
    guard.canActivate(makeContext(EmployeesController.prototype.listDirectory)),
    true,
  );
  assert.equal(
    guard.canActivate(
      makeContext(EmployeesController.prototype.findDirectoryProfile),
    ),
    true,
  );

  const blockedHandlers = [
    EmployeesController.prototype.list,
    EmployeesController.prototype.findOne,
    EmployeesController.prototype.create,
    EmployeesController.prototype.updateProfile,
    EmployeesController.prototype.updateStatus,
    EmployeesController.prototype.updateRoles,
    EmployeesController.prototype.setTemporaryPassword,
  ];
  for (const handler of blockedHandlers) {
    assert.throws(
      () => guard.canActivate(makeContext(handler)),
      ForbiddenException,
    );
  }
});

test("listDirectory scopes to active same-org users, extracts safe profile photo, and strips sensitive fields", async () => {
  let capturedWhere: Record<string, unknown> | undefined;
  let capturedSelect: Record<string, unknown> | undefined;
  const service = createService({
    user: {
      findMany: async (args: {
        where: Record<string, unknown>;
        select: Record<string, unknown>;
      }) => {
        capturedWhere = args.where;
        capturedSelect = args.select;
        return [
          {
            id: colleagueId,
            firstName: "Usman",
            lastName: "Tariq",
            email: "usman@pakeurolinks.test",
            phone: "+92 300 2222222",
            jobTitle: "Senior Counsellor",
            department: "Admissions",
            joiningDate: new Date("2025-03-10T00:00:00.000Z"),
            managerId,
            status: "ACTIVE",
            passwordHash: "MUST_NOT_LEAK",
            mustChangePassword: true,
            lastLoginAt: new Date("2026-12-01T00:00:00.000Z"),
            deactivatedAt: null,
            preferences: {
              profilePhotoDataUrl: VALID_PNG_DATA_URL,
              secretNote: "internal-only",
            },
            manager: {
              id: managerId,
              organizationId: orgId,
              firstName: "Ayesha",
              lastName: "Malik",
              jobTitle: "Branch Manager",
              department: "Operations",
              status: "ACTIVE",
              deactivatedAt: null,
            },
            userRoles: [
              { role: { id: "r-emp", key: "employee", name: "Employee" } },
            ],
          },
          {
            id: "22222222-2222-4222-8222-222222222222",
            firstName: "Zain",
            lastName: "Raza",
            email: "zain@pakeurolinks.test",
            phone: null,
            jobTitle: "Counsellor",
            department: "Visas",
            joiningDate: null,
            managerId: "inactive-mgr-id",
            status: "ACTIVE",
            preferences: {
              profilePhotoDataUrl: "data:image/svg+xml;base64,PHN2Zz4=",
            },
            manager: {
              id: "inactive-mgr-id",
              organizationId: orgId,
              firstName: "Old",
              lastName: "Manager",
              jobTitle: "Lead",
              department: "Visas",
              status: "DEACTIVATED",
              deactivatedAt: new Date("2026-01-01T00:00:00.000Z"),
            },
            userRoles: [],
          },
          {
            id: "33333333-3333-4333-8333-333333333333",
            firstName: "Hina",
            lastName: "Qureshi",
            email: "hina@pakeurolinks.test",
            phone: null,
            jobTitle: "Advisor",
            department: "Admissions",
            joiningDate: null,
            managerId: "cross-org-mgr",
            status: "ACTIVE",
            preferences: {
              profilePhotoDataUrl: VALID_JPEG_DATA_URL,
            },
            manager: {
              id: "cross-org-mgr",
              organizationId: otherOrgId,
              firstName: "External",
              lastName: "Manager",
              jobTitle: "Director",
              department: "Other",
              status: "ACTIVE",
              deactivatedAt: null,
            },
            userRoles: [],
          },
          {
            id: "44444444-4444-4444-8444-444444444444",
            firstName: "Bilal",
            lastName: "Nadeem",
            email: "bilal@pakeurolinks.test",
            phone: null,
            jobTitle: "Officer",
            department: "Operations",
            joiningDate: null,
            managerId: null,
            status: "ACTIVE",
            preferences: {
              profilePhotoDataUrl: `data:image/png;base64,${"A".repeat(2_800_001)}`,
            },
            manager: null,
            userRoles: [],
          },
          {
            id: "55555555-5555-4555-8555-555555555555",
            firstName: "Mina",
            lastName: "Sheikh",
            email: "mina@pakeurolinks.test",
            phone: null,
            jobTitle: "Officer",
            department: "Support",
            joiningDate: null,
            managerId: null,
            status: "ACTIVE",
            preferences: {
              profilePhotoDataUrl: VALID_WEBP_DATA_URL,
            },
            manager: null,
            userRoles: [],
          },
        ];
      },
    },
  });

  const result = await service.listDirectory(employeeActor, "  usman  ");

  assert.equal(capturedWhere?.organizationId, orgId);
  assert.equal(capturedWhere?.status, "ACTIVE");
  assert.equal(capturedWhere?.deactivatedAt, null);
  assert.ok(Array.isArray(capturedWhere?.OR));
  assert.equal(capturedSelect?.passwordHash, undefined);
  assert.equal(capturedSelect?.mustChangePassword, undefined);
  assert.equal(capturedSelect?.lastLoginAt, undefined);
  assert.equal(capturedSelect?.authSessions, undefined);

  assert.equal(result.length, 5);
  assert.equal(result[0].profilePhotoDataUrl, VALID_PNG_DATA_URL);
  assert.equal(result[0].manager?.firstName, "Ayesha");
  assert.equal("passwordHash" in result[0], false);
  assert.equal("preferences" in result[0], false);
  assert.equal("mustChangePassword" in result[0], false);
  assert.equal("lastLoginAt" in result[0], false);
  assert.equal("deactivatedAt" in result[0], false);
  assert.equal("authSessions" in result[0], false);
  assert.equal(
    "organizationId" in (result[0].manager as Record<string, unknown>),
    false,
  );

  // SVG data URL rejected, inactive manager masked to null.
  assert.equal(result[1].profilePhotoDataUrl, null);
  assert.equal(result[1].manager, null);
  assert.equal(result[1].managerId, null);

  // Cross-org manager masked to null, JPEG photo accepted.
  assert.equal(result[2].profilePhotoDataUrl, VALID_JPEG_DATA_URL);
  assert.equal(result[2].manager, null);
  assert.equal(result[2].managerId, null);

  // Oversized photo rejected.
  assert.equal(result[3].profilePhotoDataUrl, null);

  // Valid WEBP photo accepted.
  assert.equal(result[4].profilePhotoDataUrl, VALID_WEBP_DATA_URL);
});

test("findDirectoryProfile returns active directReports and throws 404 when missing/deactivated/cross-org", async () => {
  let capturedWhere: Record<string, unknown> | undefined;
  const service = createService({
    user: {
      findFirst: async (args: { where: Record<string, unknown> }) => {
        capturedWhere = args.where;
        if (args.where.id === managerId) {
          return {
            id: managerId,
            firstName: "Ayesha",
            lastName: "Malik",
            email: "ayesha@pakeurolinks.test",
            phone: "+92 300 3333333",
            jobTitle: "Branch Manager",
            department: "Operations",
            joiningDate: new Date("2024-01-15T00:00:00.000Z"),
            managerId: null,
            status: "ACTIVE",
            preferences: { profilePhotoDataUrl: VALID_PNG_DATA_URL },
            manager: null,
            userRoles: [
              { role: { id: "r-mgr", key: "manager", name: "Manager" } },
            ],
            teamMembers: [
              {
                id: colleagueId,
                firstName: "Usman",
                lastName: "Tariq",
                jobTitle: "Senior Counsellor",
                department: "Admissions",
              },
            ],
          };
        }
        return null;
      },
    },
  });

  const profile = await service.findDirectoryProfile(employeeActor, managerId);
  assert.equal(capturedWhere?.organizationId, orgId);
  assert.equal(capturedWhere?.status, "ACTIVE");
  assert.equal(capturedWhere?.deactivatedAt, null);
  assert.equal(profile.id, managerId);
  assert.equal(profile.profilePhotoDataUrl, VALID_PNG_DATA_URL);
  assert.equal(profile.directReports.length, 1);
  assert.equal(profile.directReports[0].id, colleagueId);
  assert.equal("preferences" in profile, false);

  await assert.rejects(
    () =>
      service.findDirectoryProfile(
        employeeActor,
        "99999999-9999-4999-8999-999999999999",
      ),
    NotFoundException,
  );
});

test("misconfigured employee-only account with employees.manage/roles.manage is still blocked from all employee mutations", async () => {

  const misconfiguredEmployee: AuthenticatedUser = {
    ...employeeActor,
    permissions: [
      "students.view",
      "employees.view",
      "employees.manage",
      "employees.assign_manager",
      "roles.manage",
    ],
  };

  // Auth hydration strips forbidden management permissions from employee-only accounts.
  const effectivePermissions = stripForbiddenEmployeePermissions(
    misconfiguredEmployee.roles,
    misconfiguredEmployee.permissions,
  );
  assert.equal(effectivePermissions.includes("employees.manage"), false);
  assert.equal(effectivePermissions.includes("employees.assign_manager"), false);
  assert.equal(effectivePermissions.includes("roles.manage"), false);
  assert.equal(effectivePermissions.includes("employees.view"), true);
  assert.equal(effectivePermissions.includes("students.view"), true);

  // Even if an unfiltered employee-only user reaches PermissionsGuard, all mutations are rejected.
  const guard = new PermissionsGuard(new Reflector());
  const makeContext = (
    user: AuthenticatedUser,
    handler: (...args: never[]) => unknown,
  ) =>
    ({
      getHandler: () => handler,
      getClass: () => EmployeesController,
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    }) as unknown as ExecutionContext;

  const mutationHandlers = [
    EmployeesController.prototype.create,
    EmployeesController.prototype.updateProfile,
    EmployeesController.prototype.updateStatus,
    EmployeesController.prototype.updateRoles,
    EmployeesController.prototype.setTemporaryPassword,
  ];
  for (const handler of mutationHandlers) {
    assert.throws(
      () => guard.canActivate(makeContext(misconfiguredEmployee, handler)),
      ForbiddenException,
    );
  }

  // Manager and Administrator permissions remain unchanged.
  const managerActor: AuthenticatedUser = {
    ...employeeActor,
    id: managerId,
    roles: [{ id: "role-mgr", key: "manager", name: "Manager" }],
    permissions: ["employees.view", "employees.view.team", "roles.view"],
  };
  assert.deepEqual(
    stripForbiddenEmployeePermissions(
      managerActor.roles,
      managerActor.permissions,
    ),
    ["employees.view", "employees.view.team", "roles.view"],
  );
  assert.equal(
    guard.canActivate(
      makeContext(managerActor, EmployeesController.prototype.list),
    ),
    true,
  );
  assert.throws(
    () =>
      guard.canActivate(
        makeContext(managerActor, EmployeesController.prototype.updateProfile),
      ),
    ForbiddenException,
  );

  const adminActor: AuthenticatedUser = {
    ...employeeActor,
    roles: [{ id: "role-admin", key: "admin", name: "Administrator" }],
    permissions: [
      "employees.view",
      "employees.view.all",
      "employees.manage",
      "roles.manage",
    ],
  };
  assert.deepEqual(
    stripForbiddenEmployeePermissions(adminActor.roles, adminActor.permissions),
    adminActor.permissions,
  );
  for (const handler of mutationHandlers) {
    assert.equal(guard.canActivate(makeContext(adminActor, handler)), true);
  }

  // RolesService refuses assigning employee/role management permissions to the Employee system role.
  const rolesService = new RolesService({
    role: {
      findFirst: async () => ({
        id: "role-emp",
        key: "employee",
        isSystem: true,
      }),
    },
  } as unknown as PrismaService);

  await assert.rejects(
    () =>
      rolesService.updateRolePermissions(adminActor, "role-emp", {
        permissionKeys: ["students.view", "employees.manage"],
      }),
    BadRequestException,
  );
  await assert.rejects(
    () =>
      rolesService.updateRolePermissions(adminActor, "role-emp", {
        permissionKeys: ["roles.manage"],
      }),
    BadRequestException,
  );
});

