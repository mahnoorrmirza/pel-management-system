import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BadRequestException,
  type ExecutionContext,
  ForbiddenException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import { PermissionsGuard } from "../src/auth/guards/permissions.guard";
import {
  applyEmployeePermissionPolicy,
  EMPLOYEE_FORBIDDEN_PERMISSIONS,
  EMPLOYEE_OPERATIONAL_SETTINGS_PERMISSIONS,
} from "../src/auth/rbac-catalog";
import { PrismaService } from "../src/prisma/prisma.service";
import { RolesService } from "../src/roles/roles.service";
import { SettingsController } from "../src/settings/settings.controller";
import { SettingsService } from "../src/settings/settings.service";
import { CustomFieldType, SystemOptionGroup } from "../src/generated/prisma/client";

const orgId = "5a941e88-9a02-430a-b257-84af84b5257f";
const employeeId = "143ca303-67a4-4f4f-91e8-47d1e4d8793c";
const managerId = "cc89d8ce-66d5-4db4-b33c-50be0ddb225f";
const adminId = "dd89d8ce-66d5-4db4-b33c-50be0ddb225f";
const optionId = "11111111-1111-4111-8111-111111111111";
const fieldId = "22222222-2222-4222-8222-222222222222";

const rawEmployeeRoles = [{ id: "role-emp", key: "employee", name: "Employee" }];
const managerRoles = [{ id: "role-mgr", key: "manager", name: "Manager" }];
const adminRoles = [{ id: "role-admin", key: "admin", name: "Administrator" }];

const employeePermissionsFromDb = [
  "dashboard.view.self",
  "students.view",
  "students.view.assigned",
  "students.create",
  "students.manage",
  "students.update.assigned",
  "applications.view",
  "tasks.view",
  // Simulate a misconfigured DB row attempting to grant forbidden org/team admin perms.
  "settings.org.manage",
  "employees.manage",
  "roles.manage",
];

const employeeActor: AuthenticatedUser = {
  id: employeeId,
  organizationId: orgId,
  email: "employee@pakeurolinks.test",
  firstName: "Sara",
  lastName: "Ali",
  phone: null,
  roles: rawEmployeeRoles,
  permissions: applyEmployeePermissionPolicy(
    rawEmployeeRoles,
    employeePermissionsFromDb,
  ),
  sessionId: "98c3f161-47af-4f42-8a7b-8dd1f1246125",
};

const managerActor: AuthenticatedUser = {
  id: managerId,
  organizationId: orgId,
  email: "manager@pakeurolinks.test",
  firstName: "Ayesha",
  lastName: "Malik",
  phone: null,
  roles: managerRoles,
  permissions: applyEmployeePermissionPolicy(managerRoles, [
    "employees.view",
    "employees.view.team",
    "roles.view",
    "students.view",
    "applications.view",
    "tasks.view",
  ]),
  sessionId: "88c3f161-47af-4f42-8a7b-8dd1f1246125",
};

const adminActor: AuthenticatedUser = {
  id: adminId,
  organizationId: orgId,
  email: "admin@pakeurolinks.test",
  firstName: "Admin",
  lastName: "User",
  phone: null,
  roles: adminRoles,
  permissions: applyEmployeePermissionPolicy(adminRoles, [
    "employees.view",
    "employees.view.all",
    "employees.manage",
    "roles.view",
    "roles.manage",
    "settings.org.manage",
    "settings.options.manage",
    "settings.fields.manage",
  ]),
  sessionId: "78c3f161-47af-4f42-8a7b-8dd1f1246125",
};

function makeContext(
  user: AuthenticatedUser,
  handler: (...args: never[]) => unknown,
): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => SettingsController,
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

test("applyEmployeePermissionPolicy grants operational settings permissions without DB changes, strips forbidden perms, and leaves Manager and Admin untouched", () => {
  for (const perm of EMPLOYEE_OPERATIONAL_SETTINGS_PERMISSIONS) {
    assert.equal(employeeActor.permissions.includes(perm), true);
  }
  for (const forbidden of EMPLOYEE_FORBIDDEN_PERMISSIONS) {
    assert.equal(employeeActor.permissions.includes(forbidden), false);
  }
  // Managers must NOT gain settings.options.manage, settings.fields.manage, or settings.org.manage.
  assert.equal(managerActor.permissions.includes("settings.options.manage"), false);
  assert.equal(managerActor.permissions.includes("settings.fields.manage"), false);
  assert.equal(managerActor.permissions.includes("settings.org.manage"), false);
  // Administrators keep all permissions unchanged.
  assert.equal(adminActor.permissions.includes("settings.org.manage"), true);
  assert.equal(adminActor.permissions.includes("settings.options.manage"), true);
  assert.equal(adminActor.permissions.includes("settings.fields.manage"), true);
});

test("PermissionsGuard allows Employees to view, create, and edit management lists and custom student fields while blocking organization settings", () => {
  const guard = new PermissionsGuard(new Reflector());

  const employeeAllowed = [
    SettingsController.prototype.getAll,
    SettingsController.prototype.listOptions,
    SettingsController.prototype.createOption,
    SettingsController.prototype.updateOption,
    SettingsController.prototype.listCustomFields,
    SettingsController.prototype.createCustomField,
    SettingsController.prototype.updateCustomField,
  ];
  for (const handler of employeeAllowed) {
    assert.equal(guard.canActivate(makeContext(employeeActor, handler)), true);
  }

  // Organization settings must remain blocked for Employees and Managers.
  assert.throws(
    () =>
      guard.canActivate(
        makeContext(employeeActor, SettingsController.prototype.updateOrganization),
      ),
    ForbiddenException,
  );
  assert.throws(
    () =>
      guard.canActivate(
        makeContext(managerActor, SettingsController.prototype.updateOrganization),
      ),
    ForbiddenException,
  );
  assert.throws(
    () =>
      guard.canActivate(
        makeContext(managerActor, SettingsController.prototype.createOption),
      ),
    ForbiddenException,
  );
  assert.throws(
    () =>
      guard.canActivate(
        makeContext(managerActor, SettingsController.prototype.createCustomField),
      ),
    ForbiddenException,
  );

  // Administrators remain allowed everywhere.
  assert.equal(
    guard.canActivate(
      makeContext(adminActor, SettingsController.prototype.updateOrganization),
    ),
    true,
  );
});

test("SettingsService allows Employees to create and edit shared options and custom student fields, while restricting permanent deletion strictly to Administrators", async () => {
  const auditActions: string[] = [];
  let deletedOptionId: string | null = null;
  let deletedFieldId: string | null = null;

  const prismaMock = {
    systemOption: {
      findFirst: async () => ({
        id: optionId,
        organizationId: orgId,
        group: SystemOptionGroup.UNIVERSITIES,
        label: "Oxford",
        value: "Oxford",
        isBuiltIn: false,
        isActive: true,
        sortOrder: 0,
      }),
    },
    customFieldDefinition: {
      findFirst: async () => ({
        id: fieldId,
        organizationId: orgId,
        key: "passport_expiry",
        label: "Passport Expiry",
        fieldType: CustomFieldType.DATE,
        options: null,
        required: false,
        sortOrder: 0,
        isActive: true,
      }),
    },
    application: { count: async () => 0 },
    student: { count: async () => 0 },
    lead: { count: async () => 0 },
    document: { count: async () => 0 },
    task: { count: async () => 0 },
    $transaction: async (
      callback: (tx: Record<string, unknown>) => Promise<unknown>,
    ) =>
      callback({
        systemOption: {
          create: async (args: { data: Record<string, unknown> }) => ({
            id: optionId,
            ...args.data,
          }),
          update: async (args: { data: Record<string, unknown> }) => ({
            id: optionId,
            group: SystemOptionGroup.UNIVERSITIES,
            label: "Updated Oxford",
            value: "Oxford",
            ...args.data,
          }),
          delete: async (args: { where: { id: string } }) => {
            deletedOptionId = args.where.id;
            return { id: args.where.id };
          },
        },
        customFieldDefinition: {
          create: async (args: { data: Record<string, unknown> }) => ({
            id: fieldId,
            ...args.data,
          }),
          update: async (args: { data: Record<string, unknown> }) => ({
            id: fieldId,
            key: "passport_expiry",
            label: "Passport Expiry Date",
            fieldType: CustomFieldType.DATE,
            ...args.data,
          }),
          delete: async (args: { where: { id: string } }) => {
            deletedFieldId = args.where.id;
            return { id: args.where.id };
          },
        },
        auditLog: {
          create: async (args: { data: { action: string } }) => {
            auditActions.push(args.data.action);
            return {};
          },
        },
      }),
  };

  const service = new SettingsService(prismaMock as unknown as PrismaService);

  // Employee can create & edit management options.
  const createdOpt = await service.createOption(employeeActor, {
    group: SystemOptionGroup.UNIVERSITIES,
    label: "University of Leeds",
  });
  assert.equal(createdOpt.label, "University of Leeds");

  const updatedOpt = await service.updateOption(employeeActor, optionId, {
    label: "Updated Oxford",
  });
  assert.equal(updatedOpt.label, "Updated Oxford");

  // Employee can create & edit custom student fields.
  const createdField = await service.createCustomField(employeeActor, {
    key: "scholarship_status",
    label: "Scholarship Status",
    fieldType: CustomFieldType.SELECT,
    options: ["Applied", "Awarded"],
    required: false,
  });
  assert.equal(createdField.key, "scholarship_status");

  const updatedField = await service.updateCustomField(employeeActor, fieldId, {
    label: "Passport Expiry Date",
    required: true,
  });
  assert.equal(updatedField.label, "Passport Expiry Date");

  // Permanent deletion is blocked for BOTH Employees and Managers.
  await assert.rejects(
    () => service.deleteOption(employeeActor, optionId),
    ForbiddenException,
  );
  await assert.rejects(
    () => service.deleteOption(managerActor, optionId),
    ForbiddenException,
  );
  await assert.rejects(
    () => service.deleteCustomField(employeeActor, fieldId),
    ForbiddenException,
  );
  await assert.rejects(
    () => service.deleteCustomField(managerActor, fieldId),
    ForbiddenException,
  );
  assert.equal(deletedOptionId, null);
  assert.equal(deletedFieldId, null);

  // Administrators retain permanent deletion.
  const delOptRes = await service.deleteOption(adminActor, optionId);
  const delFieldRes = await service.deleteCustomField(adminActor, fieldId);
  assert.deepEqual(delOptRes, { deleted: true, id: optionId });
  assert.deepEqual(delFieldRes, { deleted: true, id: fieldId });
  assert.equal(deletedOptionId, optionId);
  assert.equal(deletedFieldId, fieldId);

  assert.deepEqual(auditActions, [
    "settings.option_created",
    "settings.option_updated",
    "settings.custom_field_created",
    "settings.custom_field_updated",
    "settings.option_deleted",
    "settings.custom_field_deleted",
  ]);
});

test("RolesService refuses assigning settings.org.manage to the Employee system role", async () => {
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
        permissionKeys: ["students.view", "settings.org.manage"],
      }),
    BadRequestException,
  );
});
