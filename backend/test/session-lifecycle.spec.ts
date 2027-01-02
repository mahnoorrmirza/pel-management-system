import assert from "node:assert/strict";
import { test } from "node:test";
import { UnauthorizedException } from "@nestjs/common";
import { AuthController } from "../src/auth/auth.controller";
import {
  ABSOLUTE_SESSION_LIMIT_MS,
  AuthErrorCode,
  SERVER_INACTIVITY_GRACE_MS,
} from "../src/auth/auth-error-codes";
import { AuthService } from "../src/auth/auth.service";
import { AuthenticationGuard } from "../src/auth/guards/authentication.guard";
import { hashPassword } from "../src/auth/password-hasher";
import { RequestWithUser } from "../src/auth/interfaces/authenticated-user.interface";
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter";
import { PrismaService } from "../src/prisma/prisma.service";

const userId = "143ca303-67a4-4f4f-91e8-47d1e4d8793c";
const organizationId = "5a941e88-9a02-430a-b257-84af84b5257f";
const sessionId = "ab89d8ce-66d5-4db4-b33c-50be0ddb225f";
const roleId = "2d6b66f2-2f0b-4cb4-9db2-58df4d3f5dc7";

function createContext(request: RequestWithUser) {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
  } as never;
}

function getUnauthorizedBody(error: unknown): {
  errorCode?: string;
  message?: string;
} {
  assert.ok(error instanceof UnauthorizedException);
  assert.equal(error.getStatus(), 401);
  return error.getResponse() as { errorCode?: string; message?: string };
}

function makeActiveSession(overrides?: {
  createdAt?: Date;
  expiresAt?: Date;
  revokedAt?: Date | null;
  userStatus?: "ACTIVE" | "DEACTIVATED" | "INVITED";
  userDeactivatedAt?: Date | null;
  orgStatus?: "ACTIVE" | "DEACTIVATED" | "SUSPENDED";
  orgDeactivatedAt?: Date | null;
}) {
  const now = Date.now();
  return {
    id: sessionId,
    createdAt: overrides?.createdAt ?? new Date(now - 20 * 60 * 1000),
    expiresAt: overrides?.expiresAt ?? new Date(now + 15 * 60 * 1000),
    revokedAt: overrides?.revokedAt ?? null,
    user: {
      id: userId,
      organizationId,
      email: "employee@example.com",
      firstName: "Amina",
      lastName: "Khan",
      phone: null,
      managerId: null,
      mustChangePassword: false,
      status: overrides?.userStatus ?? "ACTIVE",
      deactivatedAt: overrides?.userDeactivatedAt ?? null,
      organization: {
        status: overrides?.orgStatus ?? "ACTIVE",
        deactivatedAt: overrides?.orgDeactivatedAt ?? null,
      },
    },
  };
}

function createRefreshService(options: {
  session?: ReturnType<typeof makeActiveSession> | null;
  verifyImpl?: (token: string, opts: Record<string, unknown>) => Promise<unknown>;
  updateManyCount?: number;
  jwtTtlSeconds?: number;
}) {
  const calls: {
    verifyOpts: Record<string, unknown> | null;
    updateManyArgs: { where: Record<string, unknown>; data: { expiresAt: Date } } | null;
    signArgs: { payload: unknown; options: Record<string, unknown> } | null;
  } = {
    verifyOpts: null,
    updateManyArgs: null,
    signArgs: null,
  };

  const prisma = {
    authSession: {
      findFirst: async () => (options.session === undefined ? makeActiveSession() : options.session),
      updateMany: async (args: { where: Record<string, unknown>; data: { expiresAt: Date } }) => {
        calls.updateManyArgs = args;
        return { count: options.updateManyCount ?? 1 };
      },
    },
    userRole: {
      findMany: async () => [
        {
          role: {
            id: roleId,
            key: "employee",
            name: "Employee",
            rolePermissions: [{ permission: { key: "students.view" } }],
          },
        },
      ],
    },
  } as unknown as PrismaService;

  const jwtService = {
    verifyAsync: async (token: string, opts: Record<string, unknown>) => {
      calls.verifyOpts = opts;
      if (options.verifyImpl) {
        return options.verifyImpl(token, opts);
      }
      return {
        sub: userId,
        organizationId,
        jti: sessionId,
      };
    },
    signAsync: async (payload: unknown, opts: Record<string, unknown>) => {
      calls.signArgs = { payload, options: opts };
      return "renewed-jwt-token";
    },
  };

  const config = {
    getOrThrow: (name: string) =>
      name === "JWT_ACCESS_TTL_SECONDS"
        ? (options.jwtTtlSeconds ?? 900)
        : "test-secret-that-is-at-least-32-chars",
  };

  const service = new AuthService(prisma, jwtService as never, config as never);
  return { service, calls };
}

test("login creates AuthSession with 35-minute idle ceiling decoupled from 15-minute JWT TTL", async () => {
  const passwordHash = await hashPassword("correct-horse-battery");
  let createdSession: { id: string; expiresAt: Date } | null = null;
  const prisma = {
    organization: {
      findUnique: async () => ({ id: organizationId, status: "ACTIVE", deactivatedAt: null }),
    },
    user: {
      findFirst: async () => ({
        id: userId,
        organizationId,
        email: "employee@example.com",
        firstName: "Amina",
        lastName: "Khan",
        phone: null,
        managerId: null,
        mustChangePassword: false,
        passwordHash,
        status: "ACTIVE",
        deactivatedAt: null,
      }),
    },
    userRole: { findMany: async () => [] },
    $transaction: async (cb: (tx: unknown) => unknown) =>
      cb({
        authSession: {
          create: async ({ data }: { data: { id: string; expiresAt: Date } }) => {
            createdSession = data;
            return {};
          },
        },
        user: { update: async () => ({}) },
        auditLog: { create: async () => ({}) },
      }),
  } as unknown as PrismaService;

  const service = new AuthService(
    prisma,
    { signAsync: async () => "jwt-15m" } as never,
    { getOrThrow: (key: string) => (key === "JWT_ACCESS_TTL_SECONDS" ? 900 : "secret") } as never,
  );

  const before = Date.now();
  const result = await service.login({
    organizationSlug: "pak-euro-links",
    email: "employee@example.com",
    password: "correct-horse-battery",
  });
  const after = Date.now();

  assert.equal(result.expiresIn, 900);
  assert.ok(createdSession);
  const expiresMs = (createdSession as { expiresAt: Date }).expiresAt.getTime();
  assert.ok(
    expiresMs >= before + SERVER_INACTIVITY_GRACE_MS - 100 &&
      expiresMs <= after + SERVER_INACTIVITY_GRACE_MS + 100,
  );
  assert.ok(Date.parse(result.sessionAbsoluteExpiresAt) >= before + ABSOLUTE_SESSION_LIMIT_MS - 100);
});

test("refreshSession renews an expired JWT past 15 minutes when AuthSession is still active", async () => {
  const createdAt = new Date(Date.now() - 20 * 60 * 1000);
  const { service, calls } = createRefreshService({
    session: makeActiveSession({
      createdAt,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    }),
  });

  const result = await service.refreshSession("Bearer expired-but-signed-jwt");
  assert.equal(result.accessToken, "renewed-jwt-token");
  assert.equal(result.tokenType, "Bearer");
  assert.equal(result.expiresIn, 900);
  assert.equal(result.user.id, userId);
  assert.equal(calls.verifyOpts?.ignoreExpiration, true);
  assert.deepEqual(calls.verifyOpts?.algorithms, ["HS256"]);
  assert.equal(calls.verifyOpts?.issuer, "pak-euro-links-api");
  assert.equal(calls.verifyOpts?.audience, "pak-euro-links-client");
  assert.deepEqual(calls.signArgs?.payload, {
    sub: userId,
    organizationId,
    jti: sessionId,
  });
  assert.equal(calls.updateManyArgs?.where.revokedAt, null);
  assert.ok(
    calls.updateManyArgs!.data.expiresAt.getTime() > Date.now() + 34 * 60 * 1000,
  );
});

test("refreshSession caps extended expiresAt at the 12-hour absolute limit", async () => {
  const createdAt = new Date(Date.now() - (ABSOLUTE_SESSION_LIMIT_MS - 5 * 60 * 1000));
  const { service, calls } = createRefreshService({
    session: makeActiveSession({
      createdAt,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    }),
  });

  await service.refreshSession("Bearer active-jwt");
  const expectedCap = createdAt.getTime() + ABSOLUTE_SESSION_LIMIT_MS;
  assert.equal(calls.updateManyArgs?.data.expiresAt.getTime(), expectedCap);
});

test("refreshSession rejects idle-expired sessions with SESSION_IDLE_EXPIRED", async () => {
  const { service } = createRefreshService({
    session: makeActiveSession({
      createdAt: new Date(Date.now() - 60 * 60 * 1000),
      expiresAt: new Date(Date.now() - 1000),
    }),
  });

  await assert.rejects(
    service.refreshSession("Bearer jwt"),
    (error: unknown) => getUnauthorizedBody(error).errorCode === AuthErrorCode.SESSION_IDLE_EXPIRED,
  );
});

test("refreshSession rejects sessions past the 12-hour absolute limit with SESSION_ABSOLUTE_LIMIT", async () => {
  const { service } = createRefreshService({
    session: makeActiveSession({
      createdAt: new Date(Date.now() - ABSOLUTE_SESSION_LIMIT_MS - 1000),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    }),
  });

  await assert.rejects(
    service.refreshSession("Bearer jwt"),
    (error: unknown) =>
      getUnauthorizedBody(error).errorCode === AuthErrorCode.SESSION_ABSOLUTE_LIMIT,
  );
});

test("refreshSession rejects revoked sessions, deactivated users, and deactivated organizations with SESSION_REVOKED", async () => {
  const cases = [
    { name: "missing session", session: null },
    { name: "revoked session", session: makeActiveSession({ revokedAt: new Date() }) },
    { name: "deactivated user", session: makeActiveSession({ userStatus: "DEACTIVATED" }) },
    { name: "soft-deactivated user", session: makeActiveSession({ userDeactivatedAt: new Date() }) },
    { name: "deactivated org", session: makeActiveSession({ orgStatus: "DEACTIVATED" }) },
    { name: "concurrent logout race", session: makeActiveSession(), updateManyCount: 0 },
  ];

  for (const testCase of cases) {
    const { service } = createRefreshService({
      session: testCase.session,
      updateManyCount: testCase.updateManyCount,
    });
    await assert.rejects(
      service.refreshSession("Bearer jwt"),
      (error: unknown) =>
        getUnauthorizedBody(error).errorCode === AuthErrorCode.SESSION_REVOKED,
      testCase.name,
    );
  }
});

test("refreshSession rejects missing or invalid tokens with INVALID_TOKEN", async () => {
  const { service } = createRefreshService({
    verifyImpl: async () => {
      throw new Error("invalid signature");
    },
  });

  await assert.rejects(
    service.refreshSession(undefined),
    (error: unknown) => getUnauthorizedBody(error).errorCode === AuthErrorCode.INVALID_TOKEN,
  );
  await assert.rejects(
    service.refreshSession("Bearer tampered"),
    (error: unknown) => getUnauthorizedBody(error).errorCode === AuthErrorCode.INVALID_TOKEN,
  );
});

test("AuthenticationGuard emits structured error codes for TOKEN_EXPIRED, INVALID_TOKEN, SESSION_REVOKED, SESSION_IDLE_EXPIRED, and SESSION_ABSOLUTE_LIMIT", async () => {
  const makeGuard = (
    verifyImpl: () => Promise<unknown>,
    diagnosticSession: ReturnType<typeof makeActiveSession> | null,
  ) =>
    new AuthenticationGuard(
      { verifyAsync: verifyImpl } as never,
      { getOrThrow: () => "test-secret" } as never,
      {
        authSession: {
          findFirst: async ({ where }: { where: Record<string, unknown> }) => {
            if ("revokedAt" in where) return null;
            return diagnosticSession;
          },
        },
      } as unknown as PrismaService,
    );

  const req = { headers: { authorization: "Bearer token" } } as RequestWithUser;

  // Missing header
  await assert.rejects(
    makeGuard(async () => ({}), null).canActivate(createContext({ headers: {} } as RequestWithUser)),
    (error: unknown) => getUnauthorizedBody(error).errorCode === AuthErrorCode.INVALID_TOKEN,
  );

  // TokenExpiredError
  await assert.rejects(
    makeGuard(async () => {
      const err = new Error("jwt expired");
      err.name = "TokenExpiredError";
      throw err;
    }, null).canActivate(createContext(req)),
    (error: unknown) => getUnauthorizedBody(error).errorCode === AuthErrorCode.TOKEN_EXPIRED,
  );

  // Invalid signature
  await assert.rejects(
    makeGuard(async () => {
      throw new Error("invalid signature");
    }, null).canActivate(createContext(req)),
    (error: unknown) => getUnauthorizedBody(error).errorCode === AuthErrorCode.INVALID_TOKEN,
  );

  const validClaims = async () => ({ sub: userId, organizationId, jti: sessionId });

  // Revoked session
  await assert.rejects(
    makeGuard(validClaims, makeActiveSession({ revokedAt: new Date() })).canActivate(createContext(req)),
    (error: unknown) => getUnauthorizedBody(error).errorCode === AuthErrorCode.SESSION_REVOKED,
  );

  // Idle expired
  await assert.rejects(
    makeGuard(
      validClaims,
      makeActiveSession({
        createdAt: new Date(Date.now() - 60 * 60 * 1000),
        expiresAt: new Date(Date.now() - 5000),
      }),
    ).canActivate(createContext(req)),
    (error: unknown) => getUnauthorizedBody(error).errorCode === AuthErrorCode.SESSION_IDLE_EXPIRED,
  );

  // Absolute 12-hour limit
  await assert.rejects(
    makeGuard(
      validClaims,
      makeActiveSession({
        createdAt: new Date(Date.now() - ABSOLUTE_SESSION_LIMIT_MS - 5000),
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      }),
    ).canActivate(createContext(req)),
    (error: unknown) => getUnauthorizedBody(error).errorCode === AuthErrorCode.SESSION_ABSOLUTE_LIMIT,
  );
});

test("AuthenticationGuard slides AuthSession.expiresAt forward using the 35-minute idle ceiling", async () => {
  let updatedExpiry: Date | null = null;
  const now = Date.now();
  const guard = new AuthenticationGuard(
    {
      verifyAsync: async () => ({ sub: userId, organizationId, jti: sessionId }),
    } as never,
    { getOrThrow: () => "test-secret" } as never,
    {
      authSession: {
        findFirst: async () => ({
          id: sessionId,
          createdAt: new Date(now - 10 * 60 * 1000),
          expiresAt: new Date(now + 10 * 60 * 1000),
          user: {
            id: userId,
            organizationId,
            email: "employee@example.com",
            firstName: "Amina",
            lastName: "Khan",
            phone: null,
            managerId: null,
            mustChangePassword: false,
          },
        }),
        update: async ({ data }: { data: { expiresAt: Date } }) => {
          updatedExpiry = data.expiresAt;
          return {};
        },
      },
      userRole: { findMany: async () => [] },
    } as unknown as PrismaService,
  );

  assert.equal(
    await guard.canActivate(
      createContext({ headers: { authorization: "Bearer valid" } } as RequestWithUser),
    ),
    true,
  );
  assert.ok(updatedExpiry);
  assert.ok((updatedExpiry as Date).getTime() >= now + SERVER_INACTIVITY_GRACE_MS - 5000);
});

test("ApiExceptionFilter preserves errorCode on structured auth errors and omits it otherwise", () => {
  const filter = new ApiExceptionFilter();
  let capturedBody: Record<string, unknown> | null = null;
  let capturedStatus = 0;

  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ method: "GET", originalUrl: "/api/v1/students" }),
      getResponse: () => ({
        status: (code: number) => {
          capturedStatus = code;
          return {
            json: (body: Record<string, unknown>) => {
              capturedBody = body;
            },
          };
        },
      }),
    }),
  } as never;

  filter.catch(
    new UnauthorizedException({
      errorCode: AuthErrorCode.TOKEN_EXPIRED,
      message: "Your access token expired.",
    }),
    host,
  );
  assert.equal(capturedStatus, 401);
  assert.equal(capturedBody?.errorCode, "TOKEN_EXPIRED");
  assert.equal(capturedBody?.message, "Your access token expired.");

  filter.catch(new UnauthorizedException("Plain error"), host);
  assert.equal("errorCode" in capturedBody!, false);
  assert.equal(capturedBody?.message, "Plain error");
});

test("AuthController exposes refresh and keepalive endpoints delegating to refreshSession", async () => {
  const seenHeaders: Array<string | undefined> = [];
  const controller = new AuthController({
    refreshSession: async (header?: string) => {
      seenHeaders.push(header);
      return { accessToken: "ok" };
    },
  } as never);

  await controller.refresh("Bearer one");
  await controller.keepAlive("Bearer two");
  assert.deepEqual(seenHeaders, ["Bearer one", "Bearer two"]);
});
