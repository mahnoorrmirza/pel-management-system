import assert from "node:assert/strict";
import { test } from "node:test";
import * as argon2 from "argon2";
import {
  collectBootstrapAdminDetails,
  BootstrapConfigurationError,
  readBootstrapAdminDetails,
  validateBootstrapPassword,
} from "../src/bootstrap/bootstrap-admin.config";
import {
  BootstrapAdminService,
  BootstrapConflictError,
} from "../src/bootstrap/bootstrap-admin.service";
import { PERMISSION_CATALOG } from "../src/auth/rbac-catalog";
import { PrismaService } from "../src/prisma/prisma.service";

const input = {
  organizationName: "Example Organization",
  organizationSlug: "example-organization",
  adminEmail: "admin@example.com",
  adminFirstName: "Example",
  adminLastName: "Administrator",
  password: "correct-horse-battery",
};

function createHarness(options: { uniqueConflictCount?: number } = {}) {
  let organization: {
    id: string;
    name: string;
    slug: string;
    status: "ACTIVE";
    deactivatedAt: null;
  } | null = null;
  let role: {
    id: string;
    name: string;
    isSystem: boolean;
    deactivatedAt: null;
  } | null = null;
  let account: {
    id: string;
    firstName: string;
    lastName: string;
    passwordHash: string;
    status: "ACTIVE";
    deactivatedAt: null;
  } | null = null;
  const permissions = new Map<string, { id: string }>();
  const rolePermissions = new Set<string>();
  let userRoleCreated = false;
  const roleMembers: string[] = [];
  const writes = {
    organization: 0,
    role: 0,
    permission: 0,
    rolePermission: 0,
    account: 0,
    userRole: 0,
    audit: 0,
  };
  const auditEvents: { data: Record<string, unknown> }[] = [];
  let userRoleOrganizationId: string | undefined;
  let transactionAttempts = 0;
  let transactionOptions: unknown;
  let nextId = 1;
  const id = () => `test-id-${nextId++}`;

  const transaction = {
    organization: {
      findUnique: async () => organization,
      create: async ({ data }: { data: { name: string; slug: string } }) => {
        writes.organization += 1;
        organization = {
          id: id(),
          ...data,
          status: "ACTIVE",
          deactivatedAt: null,
        };
        return organization;
      },
    },
    user: {
      findFirst: async () => account,
      create: async ({
        data,
      }: {
        data: {
          firstName: string;
          lastName: string;
          passwordHash: string;
        };
      }) => {
        writes.account += 1;
        account = {
          id: id(),
          firstName: data.firstName,
          lastName: data.lastName,
          passwordHash: data.passwordHash,
          status: "ACTIVE",
          deactivatedAt: null,
        };
        return account;
      },
    },
    role: {
      findUnique: async () => role,
      create: async ({
        data,
      }: {
        data: { name: string; isSystem: boolean };
      }) => {
        writes.role += 1;
        role = {
          id: id(),
          name: data.name,
          isSystem: data.isSystem,
          deactivatedAt: null,
        };
        return role;
      },
    },
    permission: {
      upsert: async ({
        where,
      }: {
        where: { key: string };
        create: { key: string };
      }) => {
        const existing = permissions.get(where.key);
        if (existing) {
          return existing;
        }
        writes.permission += 1;
        const created = { id: id() };
        permissions.set(where.key, created);
        return created;
      },
    },
    rolePermission: {
      findUnique: async ({
        where,
      }: {
        where: { roleId_permissionId: { permissionId: string } };
      }) => {
        const key = where.roleId_permissionId.permissionId;
        return rolePermissions.has(key) ? { id: key } : null;
      },
      create: async ({ data }: { data: { permissionId: string } }) => {
        writes.rolePermission += 1;
        rolePermissions.add(data.permissionId);
        return {};
      },
    },
    userRole: {
      findMany: async () => roleMembers.map((userId) => ({ userId })),
      findUnique: async () =>
        userRoleCreated ? { id: "existing-assignment" } : null,
      create: async ({
        data,
      }: {
        data: { organizationId: string; userId: string };
      }) => {
        writes.userRole += 1;
        userRoleOrganizationId = data.organizationId;
        roleMembers.push(data.userId);
        userRoleCreated = true;
        return {};
      },
    },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        writes.audit += 1;
        auditEvents.push({ data });
        return {};
      },
    },
  };
  const prisma = {
    $transaction: async (
      callback: (tx: typeof transaction) => unknown,
      transactionOptionsArg?: unknown,
    ) => {
      transactionOptions = transactionOptionsArg;
      transactionAttempts += 1;
      if (transactionAttempts <= (options.uniqueConflictCount ?? 0)) {
        throw Object.assign(new Error("Unique constraint failed"), {
          code: "P2002",
        });
      }
      return callback(transaction);
    },
  } as unknown as PrismaService;

  return {
    service: new BootstrapAdminService(prisma),
    writes,
    getAccount: () => account,
    getOrganization: () => organization,
    getPermissionCount: () => permissions.size,
    getPermissionKeys: () => [...permissions.keys()].sort(),
    getRolePermissionCount: () => rolePermissions.size,
    getAuditEvents: () => auditEvents,
    getUserRoleOrganizationId: () => userRoleOrganizationId,
    addRoleMember: (userId: string) => roleMembers.push(userId),
    getTransactionAttempts: () => transactionAttempts,
    getTransactionOptions: () => transactionOptions,
  };
}

test("bootstrap creates organization, active admin, role, permissions, and audit event", async () => {
  const harness = createHarness();

  const result = await harness.service.provision(input);

  assert.deepEqual(harness.getTransactionOptions(), {
    maxWait: 10_000,
    timeout: 30_000,
  });
  assert.deepEqual(result, {
    changed: true,
    organizationSlug: input.organizationSlug,
  });
  assert.equal(harness.getOrganization()?.name, input.organizationName);
  assert.equal(harness.getAccount()?.status, "ACTIVE");
  assert.equal(
    await argon2.verify(harness.getAccount()!.passwordHash, input.password),
    true,
  );
  assert.equal(harness.getPermissionCount(), PERMISSION_CATALOG.length);
  assert.deepEqual(
    [...harness.getPermissionKeys()].sort(),
    PERMISSION_CATALOG.map(({ key }) => key).sort(),
  );
  assert.equal(harness.getRolePermissionCount(), PERMISSION_CATALOG.length);
  assert.equal(
    harness.getUserRoleOrganizationId(),
    harness.getOrganization()?.id,
  );
  assert.equal(
    harness.getAuditEvents()[0].data.action,
    "bootstrap.admin_provisioned",
  );
  assert.equal(
    JSON.stringify(harness.getAuditEvents()[0]).includes(input.password),
    false,
  );
  assert.deepEqual(harness.writes, {
    organization: 1,
    role: 1,
    permission: PERMISSION_CATALOG.length,
    rolePermission: PERMISSION_CATALOG.length,
    account: 1,
    userRole: 1,
    audit: 1,
  });
});

test("bootstrap retries a unique-conflict race in a fresh transaction", async () => {
  const harness = createHarness({
    uniqueConflictCount: 1,
  });

  const result = await harness.service.provision(input);

  assert.deepEqual(result, {
    changed: true,
    organizationSlug: input.organizationSlug,
  });
  assert.equal(harness.getTransactionAttempts(), 2);
  assert.equal(harness.writes.organization, 1);
  assert.equal(harness.writes.account, 1);
});

test("bootstrap stops retrying after three unique conflicts", async () => {
  const harness = createHarness({ uniqueConflictCount: 4 });

  await assert.rejects(harness.service.provision(input), {
    code: "P2002",
  });

  assert.equal(harness.getTransactionAttempts(), 4);
  assert.equal(harness.writes.organization, 0);
  assert.equal(harness.writes.account, 0);
});

test("re-running bootstrap is idempotent and does not reset the password", async () => {
  const harness = createHarness();
  await harness.service.provision(input);
  const initialHash = harness.getAccount()!.passwordHash;
  const initialWrites = { ...harness.writes };

  const result = await harness.service.provision(input);

  assert.deepEqual(result, {
    changed: false,
    organizationSlug: input.organizationSlug,
  });
  assert.equal(harness.getAccount()?.passwordHash, initialHash);
  assert.deepEqual(harness.writes, initialWrites);
});

test("missing bootstrap configuration is rejected before provisioning", () => {
  assert.throws(
    () => readBootstrapAdminDetails({}),
    (error: unknown) =>
      error instanceof BootstrapConfigurationError &&
      error.message.includes("BOOTSTRAP_ORGANIZATION_NAME"),
  );
  assert.throws(
    () => validateBootstrapPassword("short"),
    BootstrapConfigurationError,
  );
});

test("interactive bootstrap collects missing organization and administrator details", async () => {
  const answers: Record<string, string> = {
    "Organization name: ": "Example Organization",
    "Organization slug: ": "example-organization",
    "Administrator email: ": "admin@example.com",
    "Administrator first name: ": "Example",
    "Administrator last name: ": "Administrator",
  };
  const prompts: string[] = [];

  const details = await collectBootstrapAdminDetails({}, async (message) => {
    prompts.push(message);
    return answers[message];
  });

  assert.deepEqual(details, {
    organizationName: "Example Organization",
    organizationSlug: "example-organization",
    adminEmail: "admin@example.com",
    adminFirstName: "Example",
    adminLastName: "Administrator",
  });
  assert.equal(prompts.length, 5);
  assert.ok(
    prompts.every((message) => !message.toLowerCase().includes("password")),
  );
});

test("an existing email with conflicting credentials is rejected without changing its account", async () => {
  const harness = createHarness();
  await harness.service.provision(input);
  const before = { ...harness.getAccount()! };
  const initialWrites = { ...harness.writes };

  await assert.rejects(
    harness.service.provision({
      ...input,
      password: "a-different-password",
    }),
    BootstrapConflictError,
  );

  assert.deepEqual(harness.getAccount(), before);
  assert.deepEqual(harness.writes, initialWrites);
});

test("bootstrap refuses to grant admin permissions to existing members of the admin role", async () => {
  const harness = createHarness();
  await harness.service.provision(input);
  const initialWrites = { ...harness.writes };
  harness.addRoleMember("other-employee");

  await assert.rejects(
    harness.service.provision(input),
    BootstrapConflictError,
  );

  assert.deepEqual(harness.writes, initialWrites);
});
