import assert from "node:assert/strict";
import { test } from "node:test";
import { UnauthorizedException } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { AuthService } from "../src/auth/auth.service";
import { LoginDto } from "../src/auth/dto/login.dto";
import { hashPassword } from "../src/auth/password-hasher";
import { PrismaService } from "../src/prisma/prisma.service";

const userId = "143ca303-67a4-4f4f-91e8-47d1e4d8793c";
const organizationId = "5a941e88-9a02-430a-b257-84af84b5257f";
const roleId = "ab89d8ce-66d5-4db4-b33c-50be0ddb225f";

const activeOrganization = {
  id: organizationId,
  status: "ACTIVE",
  deactivatedAt: null,
};

const activeAccount = {
  id: userId,
  organizationId,
  email: "employee@example.com",
  firstName: "Example",
  lastName: "Employee",
  phone: null,
  passwordHash: "",
  status: "ACTIVE",
  deactivatedAt: null,
};

async function createHarness(
  options?: {
    organization?: {
      id: string;
      status: "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
      deactivatedAt: Date | null;
    } | null;
    account?: {
      id: string;
      organizationId: string;
      email: string;
      firstName: string;
      lastName: string;
      phone: string | null;
      passwordHash: string;
      status: "INVITED" | "ACTIVE" | "DEACTIVATED";
      deactivatedAt: Date | null;
    } | null;
    transactionError?: Error & { code?: string };
  },
  password = "correct-horse-battery",
) {
  const passwordHash = await hashPassword(password);
  const account = options?.account
    ? { ...options.account, passwordHash }
    : null;
  const calls = {
    sessionCreate: 0,
    userUpdate: 0,
    auditCreate: 0,
  };
  let createdSession: unknown;
  let signedPayload: unknown;
  let signedOptions: Record<string, unknown> | undefined;
  const loginDenialLogs: string[] = [];
  const transaction = {
    authSession: {
      create: async ({ data }: { data: unknown }) => {
        calls.sessionCreate += 1;
        createdSession = data;
        return {};
      },
    },
    user: {
      update: async () => {
        calls.userUpdate += 1;
        return {};
      },
    },
    auditLog: {
      create: async () => {
        calls.auditCreate += 1;
        return {};
      },
    },
  };
  const prisma = {
    organization: {
      findUnique: async () =>
        options?.organization === undefined
          ? activeOrganization
          : options.organization,
    },
    user: {
      findFirst: async () => account,
    },
    userRole: {
      findMany: async () => [
        {
          role: {
            id: roleId,
            key: "employee",
            name: "Employee",
            rolePermissions: [{ permission: { key: "employees.view" } }],
          },
        },
      ],
    },
    $transaction: async (callback: (tx: typeof transaction) => unknown) => {
      if (options?.transactionError) {
        throw options.transactionError;
      }
      return callback(transaction);
    },
  } as unknown as PrismaService;
  const jwtService = {
    signAsync: async (payload: unknown, options: Record<string, unknown>) => {
      signedPayload = payload;
      signedOptions = options;
      return "signed-access-token";
    },
  };
  const config = {
    getOrThrow: (name: string) =>
      name === "JWT_ACCESS_TTL_SECONDS" ? 900 : undefined,
  };

  const service = new AuthService(prisma, jwtService as never, config as never);
  Object.defineProperty(service, "logger", {
    value: {
      warn: (message: string) => loginDenialLogs.push(message),
      error: () => undefined,
    },
  });

  return {
    service,
    calls,
    passwordHash,
    loginDenialLogs,
    getCreatedSession: () => createdSession,
    getSignedPayload: () => signedPayload,
    getSignedOptions: () => signedOptions,
  };
}

test("login signs one session-linked jti and returns profile without a password hash", async () => {
  const {
    service,
    calls,
    getCreatedSession,
    getSignedPayload,
    getSignedOptions,
  } = await createHarness({
    account: activeAccount,
  });

  const result = await service.login({
    organizationSlug: "pak-euro-links",
    email: "employee@example.com",
    password: "correct-horse-battery",
  });

  assert.equal(result.accessToken, "signed-access-token");
  assert.equal(result.tokenType, "Bearer");
  assert.equal(result.expiresIn, 900);
  assert.equal(result.user.id, userId);
  assert.deepEqual(result.user.roles, [
    { id: roleId, key: "employee", name: "Employee" },
  ]);
  assert.deepEqual(result.user.permissions, [
    "employees.view",
    "settings.options.manage",
    "settings.fields.manage",
  ]);
  assert.equal("passwordHash" in result.user, false);
  const sessionId = (getCreatedSession() as { id: string }).id;
  assert.equal((getSignedPayload() as { jti: string }).jti, sessionId);
  assert.equal((getSignedOptions() as { jwtid?: string }).jwtid, undefined);
  assert.equal((getSignedOptions() as { expiresIn: number }).expiresIn, 900);
  assert.deepEqual(calls, {
    sessionCreate: 1,
    userUpdate: 1,
    auditCreate: 1,
  });
});

test("login accepts an Argon2id password hash created by the bootstrap hash utility", async () => {
  const bootstrapPassword = "test-only-bootstrap-password";
  const { service } = await createHarness(
    { account: activeAccount },
    bootstrapPassword,
  );

  const result = await service.login({
    organizationSlug: "pak-euro-links",
    email: "employee@example.com",
    password: bootstrapPassword,
  });

  assert.equal(result.user.id, userId);
  assert.equal(result.accessToken, "signed-access-token");
});

test("login preserves unexpected database transaction failures for server logging", async () => {
  const transactionError = Object.assign(
    new Error("Missing authentication table"),
    { code: "P2021" },
  );
  const { service } = await createHarness({
    account: activeAccount,
    transactionError,
  });

  await assert.rejects(
    service.login({
      organizationSlug: "pak-euro-links",
      email: "employee@example.com",
      password: "correct-horse-battery",
    }),
    (error: unknown) => error === transactionError,
  );
});

test("login DTO normalizes organization slug and email the same way as bootstrap", () => {
  const dto = plainToInstance(LoginDto, {
    organizationSlug: " Example-Organization ",
    email: " ADMIN@EXAMPLE.COM ",
    password: "  unchanged test password  ",
  });

  assert.equal(dto.organizationSlug, "example-organization");
  assert.equal(dto.email, "admin@example.com");
  assert.equal(dto.password, "  unchanged test password  ");
});

test("login rejects incorrect credentials using a generic message", async () => {
  const { service } = await createHarness({
    account: activeAccount,
  });

  await assert.rejects(
    service.login({
      organizationSlug: "pak-euro-links",
      email: "employee@example.com",
      password: "wrong-password",
    }),
    (error: unknown) =>
      error instanceof UnauthorizedException &&
      error.message === "Invalid email or password",
  );
});

test("login uses the same generic error for an unknown employee", async () => {
  const { service } = await createHarness();

  await assert.rejects(
    service.login({
      organizationSlug: "pak-euro-links",
      email: "unknown@example.com",
      password: "wrong-password",
    }),
    (error: unknown) =>
      error instanceof UnauthorizedException &&
      error.message === "Invalid email or password",
  );
});

test("login rejects accounts that are not active", async () => {
  const { service } = await createHarness({
    account: { ...activeAccount, status: "INVITED" },
  });

  await assert.rejects(
    service.login({
      organizationSlug: "pak-euro-links",
      email: "employee@example.com",
      password: "correct-horse-battery",
    }),
    (error: unknown) =>
      error instanceof UnauthorizedException &&
      error.message === "Invalid email or password",
  );
});

test("login rejects an inactive organization without disclosing its state", async () => {
  const { service } = await createHarness({
    organization: { ...activeOrganization, status: "DEACTIVATED" },
    account: activeAccount,
  });

  await assert.rejects(
    service.login({
      organizationSlug: "pak-euro-links",
      email: "employee@example.com",
      password: "correct-horse-battery",
    }),
    (error: unknown) =>
      error instanceof UnauthorizedException &&
      error.message === "Invalid email or password",
  );
});

test("login logs expected denial reasons without credential or identity data", async () => {
  const cases = [
    {
      name: "organization missing",
      options: { organization: null },
      password: "correct-horse-battery",
      expected: {
        event: "auth.login.denied",
        stage: "organization_lookup",
        reason: "organization_not_found",
      },
    },
    {
      name: "account missing",
      options: { account: null },
      password: "correct-horse-battery",
      expected: {
        event: "auth.login.denied",
        stage: "account_lookup",
        reason: "account_not_found",
      },
    },
    {
      name: "password mismatch",
      options: { account: activeAccount },
      password: "wrong-password",
      expected: {
        event: "auth.login.denied",
        stage: "credential_validation",
        reason: "password_mismatch",
      },
    },
    {
      name: "account inactive",
      options: { account: { ...activeAccount, status: "INVITED" as const } },
      password: "correct-horse-battery",
      expected: {
        event: "auth.login.denied",
        stage: "credential_validation",
        reason: "account_inactive",
      },
    },
    {
      name: "account deactivated",
      options: {
        account: {
          ...activeAccount,
          status: "DEACTIVATED" as const,
        },
      },
      password: "correct-horse-battery",
      expected: {
        event: "auth.login.denied",
        stage: "credential_validation",
        reason: "account_deactivated",
      },
    },
    {
      name: "soft-deactivated account",
      options: {
        account: {
          ...activeAccount,
          deactivatedAt: new Date("2026-01-01T00:00:00.000Z"),
        },
      },
      password: "correct-horse-battery",
      expected: {
        event: "auth.login.denied",
        stage: "credential_validation",
        reason: "account_deactivated",
      },
    },
    {
      name: "organization inactive",
      options: {
        organization: { ...activeOrganization, status: "SUSPENDED" as const },
        account: activeAccount,
      },
      password: "correct-horse-battery",
      expected: {
        event: "auth.login.denied",
        stage: "credential_validation",
        reason: "organization_inactive",
      },
    },
    {
      name: "organization deactivated",
      options: {
        organization: {
          ...activeOrganization,
          status: "DEACTIVATED" as const,
        },
        account: activeAccount,
      },
      password: "correct-horse-battery",
      expected: {
        event: "auth.login.denied",
        stage: "credential_validation",
        reason: "organization_deactivated",
      },
    },
    {
      name: "soft-deactivated organization",
      options: {
        organization: {
          ...activeOrganization,
          deactivatedAt: new Date("2026-01-01T00:00:00.000Z"),
        },
        account: activeAccount,
      },
      password: "correct-horse-battery",
      expected: {
        event: "auth.login.denied",
        stage: "credential_validation",
        reason: "organization_deactivated",
      },
    },
  ];

  for (const testCase of cases) {
    const harness = await createHarness(testCase.options);
    await assert.rejects(
      harness.service.login({
        organizationSlug: "pak-euro-links",
        email: "private-person@example.com",
        password: testCase.password,
      }),
      (error: unknown) =>
        error instanceof UnauthorizedException &&
        error.message === "Invalid email or password",
      testCase.name,
    );

    assert.deepEqual(
      harness.loginDenialLogs.map((entry) => JSON.parse(entry)),
      [testCase.expected],
      testCase.name,
    );
    assert.equal(
      harness.loginDenialLogs.join("").includes("private-person@example.com"),
      false,
      testCase.name,
    );
    assert.equal(
      harness.loginDenialLogs.join("").includes(testCase.password),
      false,
      testCase.name,
    );
  }
});

test("logout revokes only the authenticated user's current session", async () => {
  let sessionUpdate: unknown;
  const prisma = {
    $transaction: async (callback: (tx: unknown) => unknown) =>
      callback({
        authSession: {
          updateMany: async (args: unknown) => {
            sessionUpdate = args;
            return { count: 1 };
          },
        },
        auditLog: { create: async () => ({}) },
      }),
  } as unknown as PrismaService;
  const service = new AuthService(
    prisma,
    { signAsync: async () => "unused" } as never,
    { getOrThrow: () => 900 } as never,
  );

  assert.deepEqual(
    await service.logout({
      id: userId,
      organizationId,
      email: "employee@example.com",
      firstName: "Example",
      lastName: "Employee",
      phone: null,
      roles: [],
      permissions: [],
      sessionId: "ab89d8ce-66d5-4db4-b33c-50be0ddb225f",
    }),
    { success: true },
  );
  assert.deepEqual(sessionUpdate, {
    where: {
      id: "ab89d8ce-66d5-4db4-b33c-50be0ddb225f",
      userId,
      organizationId,
      revokedAt: null,
    },
    data: {
      revokedAt: (sessionUpdate as { data: { revokedAt: Date } }).data
        .revokedAt,
    },
  });
});
