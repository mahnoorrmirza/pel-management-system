import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { UnauthorizedException } from "@nestjs/common";
import { OrganizationStatus, UserStatus } from "../src/generated/prisma/client";
import { AuthService } from "../src/auth/auth.service";
import { MailService } from "../src/auth/mail.service";
import { validateEnvironment } from "../src/config/environment";
import { PrismaService } from "../src/prisma/prisma.service";

const orgId = "5a941e88-9a02-430a-b257-84af84b5257f";
const userId = "143ca303-67a4-4f4f-91e8-47d1e4d8793c";

test("forgotPassword reports honestly when SMTP is not configured", async () => {
  const prisma = {} as PrismaService;
  const mail = {
    getStatus: () => ({ configured: false, missingKeys: ["SMTP_HOST"] }),
  } as unknown as MailService;
  const config = { get: () => "" };
  const service = new AuthService(prisma, {} as never, config as never, mail);

  const res = await service.forgotPassword({
    email: "user@example.test",
    organizationSlug: "pak-euro-links",
  });
  assert.equal(res.emailDeliveryConfigured, false);
  assert.match(res.message, /not yet enabled/i);
});

test("forgotPassword stores only SHA-256 token hash and sends SMTP email when configured", async () => {
  let savedHash = "";
  let sentUrl = "";
  let invalidatedPrior = false;

  const prisma = {
    organization: {
      findUnique: async () => ({
        id: orgId,
        status: OrganizationStatus.ACTIVE,
        deactivatedAt: null,
      }),
    },
    user: {
      findFirst: async () => ({
        id: userId,
        organizationId: orgId,
        email: "user@example.test",
      }),
    },
    passwordResetToken: {
      updateMany: async () => {
        invalidatedPrior = true;
        return { count: 1 };
      },
      create: async (args: { data: { tokenHash: string } }) => {
        savedHash = args.data.tokenHash;
        return {};
      },
    },
    auditLog: { create: async () => ({}) },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(prisma),
  } as unknown as PrismaService;

  const mail = {
    getStatus: () => ({ configured: true, missingKeys: [] }),
    sendPasswordResetEmail: async (_to: string, resetUrl: string) => {
      sentUrl = resetUrl;
    },
  } as unknown as MailService;

  const config = {
    get: (key: string) =>
      key === "PASSWORD_RESET_URL_BASE" ? "https://portal.example.test" : "",
  };

  const service = new AuthService(prisma, {} as never, config as never, mail);
  const res = await service.forgotPassword({
    email: "user@example.test",
    organizationSlug: "pak-euro-links",
  });

  assert.equal(res.emailDeliveryConfigured, true);
  assert.equal(invalidatedPrior, true);
  assert.ok(sentUrl.startsWith("https://portal.example.test/?resetToken="));
  const rawToken = decodeURIComponent(sentUrl.split("resetToken=")[1] ?? "");
  assert.notEqual(savedHash, rawToken);
  assert.equal(savedHash, createHash("sha256").update(rawToken).digest("hex"));
});

test("resetPassword consumes token atomically, updates password hash, revokes sessions, and rejects invalid tokens", async () => {
  const rawToken = "a".repeat(48);
  const expectedHash = createHash("sha256").update(rawToken).digest("hex");
  let revokedSessions = false;
  let updatedHash = "";
  let auditAction = "";

  const prisma = {
    passwordResetToken: {
      findFirst: async (args: { where: { tokenHash: string } }) =>
        args.where.tokenHash === expectedHash
          ? { id: "tok-1", organizationId: orgId, userId }
          : null,
      updateMany: async () => ({ count: 1 }),
    },
    user: {
      update: async (args: { data: { passwordHash: string } }) => {
        updatedHash = args.data.passwordHash;
        return {};
      },
    },
    authSession: {
      updateMany: async () => {
        revokedSessions = true;
        return { count: 2 };
      },
    },
    auditLog: {
      create: async (args: { data: { action: string } }) => {
        auditAction = args.data.action;
        return {};
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(prisma),
  } as unknown as PrismaService;

  const service = new AuthService(prisma, {} as never, { get: () => "" } as never);

  await assert.rejects(
    () => service.resetPassword({ token: "b".repeat(48), newPassword: "StrongPassword123!" }),
    UnauthorizedException,
  );

  const ok = await service.resetPassword({
    token: rawToken,
    newPassword: "StrongPassword123!",
  });
  assert.deepEqual(ok, { success: true });
  assert.ok(updatedHash.startsWith("$argon2id$"));
  assert.equal(revokedSessions, true);
  assert.equal(auditAction, "auth.password_reset_completed");
});

test("production environment validation requires complete SMTP fields when SMTP_HOST is set", () => {
  const base = {
    NODE_ENV: "production",
    PORT: "3000",
    FRONTEND_ORIGIN: "https://portal.example.test",
    DATABASE_URL: "mysql://user:pass@db.example.test:3306/pel?sslaccept=strict",
    JWT_ACCESS_SECRET: "x".repeat(40),
  };

  assert.throws(
    () => validateEnvironment({ ...base, SMTP_HOST: "smtp.example.test" }),
    /missing SMTP_USER, SMTP_PASS, SMTP_FROM/,
  );

  assert.throws(
    () =>
      validateEnvironment({
        ...base,
        PASSWORD_RESET_URL_BASE: "http://insecure.example.test",
      }),
    /HTTPS/,
  );

  assert.ok(
    validateEnvironment({
      ...base,
      SMTP_HOST: "smtp.example.test",
      SMTP_USER: "mailer@example.test",
      SMTP_PASS: "secret-value",
      SMTP_FROM: "no-reply@example.test",
      PASSWORD_RESET_URL_BASE: "https://portal.example.test",
    }),
  );
});
