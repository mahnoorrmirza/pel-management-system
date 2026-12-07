import assert from "node:assert/strict";
import { test } from "node:test";
import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { REQUIRED_PERMISSIONS_KEY } from "../src/auth/decorators/require-permissions.decorator";
import { AuthenticationGuard } from "../src/auth/guards/authentication.guard";
import { PermissionsGuard } from "../src/auth/guards/permissions.guard";
import { RequestWithUser } from "../src/auth/interfaces/authenticated-user.interface";
import { PrismaService } from "../src/prisma/prisma.service";

function createContext(request: RequestWithUser) {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
  } as never;
}

test("authentication guard rejects requests without a bearer token", async () => {
  const guard = new AuthenticationGuard(
    { verifyAsync: async () => ({}) } as never,
    { getOrThrow: () => "test-secret" } as never,
    {} as PrismaService,
  );

  await assert.rejects(
    guard.canActivate(createContext({ headers: {} } as RequestWithUser)),
    (error: unknown) =>
      error instanceof UnauthorizedException && error.getStatus() === 401,
  );
});

test("authentication guard rejects tokens for revoked or unknown sessions", async () => {
  let queriedOrganizationId: string | undefined;
  const guard = new AuthenticationGuard(
    {
      verifyAsync: async () => ({
        sub: "143ca303-67a4-4f4f-91e8-47d1e4d8793c",
        organizationId: "5a941e88-9a02-430a-b257-84af84b5257f",
        jti: "ab89d8ce-66d5-4db4-b33c-50be0ddb225f",
      }),
    } as never,
    { getOrThrow: () => "test-secret" } as never,
    {
      authSession: {
        findFirst: async ({ where }: { where: { organizationId: string } }) => {
          queriedOrganizationId = where.organizationId;
          return null;
        },
      },
    } as unknown as PrismaService,
  );
  const request = {
    headers: { authorization: "Bearer valid-format-token" },
  } as RequestWithUser;

  await assert.rejects(
    guard.canActivate(createContext(request)),
    (error: unknown) =>
      error instanceof UnauthorizedException && error.getStatus() === 401,
  );
  assert.equal(queriedOrganizationId, "5a941e88-9a02-430a-b257-84af84b5257f");
});

test("permissions guard forbids a missing permission and allows an assigned one", () => {
  const reflector = {
    getAllAndOverride: (key: string) =>
      key === REQUIRED_PERMISSIONS_KEY ? ["employees.manage"] : undefined,
  } as unknown as Reflector;
  const guard = new PermissionsGuard(reflector);
  const request = {
    user: {
      id: "143ca303-67a4-4f4f-91e8-47d1e4d8793c",
      organizationId: "5a941e88-9a02-430a-b257-84af84b5257f",
      email: "employee@example.com",
      firstName: "Example",
      lastName: "Employee",
      phone: null,
      roles: [],
      permissions: ["employees.view"],
      sessionId: "ab89d8ce-66d5-4db4-b33c-50be0ddb225f",
    },
  } as RequestWithUser;
  const context = createContext(request);

  assert.throws(
    () => guard.canActivate(context),
    (error: unknown) =>
      error instanceof ForbiddenException && error.getStatus() === 403,
  );

  request.user.permissions.push("employees.manage");
  assert.equal(guard.canActivate(context), true);
});

test("permissions guard rejects a protected request without an authenticated user", () => {
  const guard = new PermissionsGuard({
    getAllAndOverride: () => ["employees.view"],
  } as unknown as Reflector);

  assert.throws(
    () => guard.canActivate(createContext({ headers: {} } as RequestWithUser)),
    (error: unknown) =>
      error instanceof UnauthorizedException && error.getStatus() === 401,
  );
});
