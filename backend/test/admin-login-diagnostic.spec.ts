import assert from "node:assert/strict";
import { test } from "node:test";
import { hashPassword } from "../src/auth/password-hasher";
import { AdminLoginDiagnosticService } from "../src/diagnostics/admin-login-diagnostic.service";
import { PrismaService } from "../src/prisma/prisma.service";

const identity = {
  email: "admin@example.test",
  organizationSlug: "example-organization",
};

function createHarness(
  options: {
    organization?: {
      id: string;
      status: "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
      deactivatedAt: Date | null;
    } | null;
    user?: {
      id: string;
      status: "INVITED" | "ACTIVE" | "DEACTIVATED";
      deactivatedAt: Date | null;
      passwordHash: string;
    } | null;
    adminUsers?: {
      email: string;
      status: "INVITED" | "ACTIVE" | "DEACTIVATED";
    }[];
    adminRole?: boolean;
  } = {},
) {
  const queries: {
    organization?: unknown;
    user?: unknown;
    password?: unknown;
    userRole?: unknown;
    adminUsers?: unknown;
  } = {};
  const prisma = {
    organization: {
      findUnique: async (query: unknown) => {
        queries.organization = query;
        return options.organization ?? null;
      },
    },
    user: {
      findFirst: async (query: unknown) => {
        queries.user = query;
        return options.user ?? null;
      },
      findUnique: async (query: unknown) => {
        queries.password = query;
        return options.user
          ? { passwordHash: options.user.passwordHash }
          : null;
      },
      findMany: async (query: unknown) => {
        queries.adminUsers = query;
        return options.adminUsers ?? [];
      },
    },
    userRole: {
      findFirst: async (query: unknown) => {
        queries.userRole = query;
        return options.adminRole ? { id: "role-assignment" } : null;
      },
    },
  } as unknown as PrismaService;

  return {
    service: new AdminLoginDiagnosticService(prisma),
    queries,
  };
}

test("admin lookup returns one organization-scoped administrator summary", async () => {
  const harness = createHarness({
    organization: {
      id: "organization-id",
      status: "ACTIVE",
      deactivatedAt: null,
    },
    adminUsers: [{ email: "admin@example.test", status: "ACTIVE" }],
  });

  const result = await harness.service.findOrganizationAdmins("pak-euro-links");

  assert.deepEqual(result, [{ email: "admin@example.test", status: "ACTIVE" }]);
  assert.deepEqual((harness.queries.organization as { where: unknown }).where, {
    slug: "pak-euro-links",
  });
  assert.deepEqual((harness.queries.adminUsers as { where: unknown }).where, {
    organizationId: "organization-id",
    userRoles: {
      some: {
        organizationId: "organization-id",
        role: { organizationId: "organization-id", key: "admin" },
      },
    },
  });
  assert.deepEqual((harness.queries.adminUsers as { select: unknown }).select, {
    email: true,
    status: true,
  });
});

test("admin lookup returns every matching administrator separately", async () => {
  const admins = [
    { email: "first@example.test", status: "ACTIVE" as const },
    { email: "second@example.test", status: "DEACTIVATED" as const },
  ];
  const harness = createHarness({
    organization: {
      id: "organization-id",
      status: "ACTIVE",
      deactivatedAt: null,
    },
    adminUsers: admins,
  });

  const result = await harness.service.findOrganizationAdmins("pak-euro-links");

  assert.deepEqual(result, admins);
});

test("admin lookup returns no accounts when none match or organization is missing", async () => {
  const noAdmins = createHarness({
    organization: {
      id: "organization-id",
      status: "ACTIVE",
      deactivatedAt: null,
    },
  });
  const missingOrganization = createHarness();

  assert.deepEqual(
    await noAdmins.service.findOrganizationAdmins("pak-euro-links"),
    [],
  );
  assert.deepEqual(
    await missingOrganization.service.findOrganizationAdmins("pak-euro-links"),
    [],
  );
  assert.equal(missingOrganization.queries.adminUsers, undefined);
});

test("diagnostic checks only the matching organization, user, and scoped admin role", async () => {
  const password = "fictional-test-password";
  const passwordHash = await hashPassword(password);
  const harness = createHarness({
    organization: {
      id: "organization-id",
      status: "ACTIVE",
      deactivatedAt: null,
    },
    user: {
      id: "user-id",
      status: "ACTIVE",
      deactivatedAt: null,
      passwordHash,
    },
    adminRole: true,
  });

  const result = await harness.service.diagnose({ ...identity, password });

  assert.deepEqual(result, {
    organizationExists: true,
    organizationActive: true,
    userExistsInOrganization: true,
    userActive: true,
    userDeactivatedAtIsNull: true,
    hasOrganizationScopedAdminRole: true,
    passwordMatch: true,
  });
  assert.deepEqual((harness.queries.userRole as { where: unknown }).where, {
    organizationId: "organization-id",
    userId: "user-id",
    role: { organizationId: "organization-id", key: "admin" },
  });
  assert.deepEqual((harness.queries.password as { where: unknown }).where, {
    id_organizationId: {
      id: "user-id",
      organizationId: "organization-id",
    },
  });
  assert.equal(JSON.stringify(result).includes(passwordHash), false);

  const incorrectPassword = await harness.service.diagnose({
    ...identity,
    password: "incorrect-fictional-password",
  });
  assert.equal(incorrectPassword.passwordMatch, false);
});

test("diagnostic handles a missing organization without querying user records", async () => {
  const harness = createHarness();

  const result = await harness.service.diagnose(identity);

  assert.deepEqual(result, {
    organizationExists: false,
    organizationActive: false,
    userExistsInOrganization: false,
    userActive: false,
    userDeactivatedAtIsNull: false,
    hasOrganizationScopedAdminRole: false,
  });
  assert.equal(harness.queries.user, undefined);
  assert.equal(harness.queries.userRole, undefined);
});

test("diagnostic treats a soft-deactivated organization as inactive", async () => {
  const harness = createHarness({
    organization: {
      id: "organization-id",
      status: "ACTIVE",
      deactivatedAt: new Date("2026-01-01T00:00:00.000Z"),
    },
  });

  const result = await harness.service.diagnose(identity);

  assert.equal(result.organizationExists, true);
  assert.equal(result.organizationActive, false);
});

test("diagnostic does not fetch the password hash unless verification is requested", async () => {
  const harness = createHarness({
    organization: {
      id: "organization-id",
      status: "SUSPENDED",
      deactivatedAt: null,
    },
    user: {
      id: "user-id",
      status: "DEACTIVATED",
      deactivatedAt: new Date("2026-01-01T00:00:00.000Z"),
      passwordHash: "not-selected",
    },
  });

  const result = await harness.service.diagnose(identity);
  const userQuery = harness.queries.user as {
    select: Record<string, unknown>;
  };

  assert.equal(result.organizationActive, false);
  assert.equal(result.userActive, false);
  assert.equal(result.userDeactivatedAtIsNull, false);
  assert.equal(userQuery.select.passwordHash, undefined);
  assert.equal(result.passwordMatch, undefined);
  assert.equal(harness.queries.password, undefined);
});
