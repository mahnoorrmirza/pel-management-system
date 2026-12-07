import { isEmail } from "class-validator";
import { Prisma, UserStatus } from "../generated/prisma/client";
import type { PrismaClient } from "../generated/prisma/client";
import { hashPassword } from "../auth/password-hasher";
import { validateBootstrapPassword } from "../bootstrap/bootstrap-admin.config";

const ADMIN_ROLE_KEY = "admin";
const RECOVERY_CONFIRMATION = "RECOVER ADMIN";

export interface AdminRecoveryCandidate {
  id: string;
  email: string;
  status: UserStatus;
}

export class AdminRecoveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminRecoveryError";
  }
}

export function normalizeRecoveryEmail(value: string): string {
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !isEmail(email)) {
    throw new AdminRecoveryError("Enter a valid email address.");
  }
  return email;
}

export class AdminRecoveryService {
  constructor(private readonly prisma: PrismaClient) {}

  async listOrganizationAdmins(
    organizationSlug: string,
  ): Promise<AdminRecoveryCandidate[]> {
    const organization = await this.prisma.organization.findUnique({
      where: { slug: organizationSlug },
      select: { id: true },
    });

    if (!organization) {
      throw new AdminRecoveryError(
        "The configured organization was not found.",
      );
    }

    return this.prisma.user.findMany({
      where: {
        organizationId: organization.id,
        userRoles: {
          some: {
            organizationId: organization.id,
            role: {
              organizationId: organization.id,
              key: ADMIN_ROLE_KEY,
            },
          },
        },
      },
      select: { id: true, email: true, status: true },
      orderBy: { email: "asc" },
    });
  }

  async assertEmailAvailable(
    organizationSlug: string,
    selectedUserId: string,
    emailInput: string,
  ): Promise<void> {
    const email = normalizeRecoveryEmail(emailInput);
    const organization = await this.prisma.organization.findUnique({
      where: { slug: organizationSlug },
      select: { id: true },
    });

    if (!organization) {
      throw new AdminRecoveryError(
        "The configured organization was not found.",
      );
    }

    const existingAccount = await this.prisma.user.findFirst({
      where: {
        organizationId: organization.id,
        email,
        id: { not: selectedUserId },
      },
      select: { id: true },
    });

    if (existingAccount) {
      throw new AdminRecoveryError(
        "That email is already assigned to another account in this organization.",
      );
    }
  }

  async recover(input: {
    organizationSlug: string;
    userId: string;
    email: string;
    password: string;
    confirmationPhrase: string;
  }): Promise<{ sessionsRevoked: number }> {
    if (input.confirmationPhrase !== RECOVERY_CONFIRMATION) {
      throw new AdminRecoveryError(
        "Recovery cancelled; no account changes were made.",
      );
    }

    const email = normalizeRecoveryEmail(input.email);
    validateBootstrapPassword(input.password);
    const passwordHash = await hashPassword(input.password);
    const changedAt = new Date();

    try {
      return await this.prisma.$transaction(async (transaction) => {
        const organization = await transaction.organization.findUnique({
          where: { slug: input.organizationSlug },
          select: { id: true },
        });
        if (!organization) {
          throw new AdminRecoveryError(
            "The configured organization was not found.",
          );
        }

        const account = await transaction.user.findFirst({
          where: {
            id: input.userId,
            organizationId: organization.id,
          },
          select: { id: true },
        });
        if (!account) {
          throw new AdminRecoveryError(
            "The selected administrator is no longer available.",
          );
        }

        const adminRole = await transaction.userRole.findFirst({
          where: {
            organizationId: organization.id,
            userId: account.id,
            role: {
              organizationId: organization.id,
              key: ADMIN_ROLE_KEY,
            },
          },
          select: { id: true },
        });
        if (!adminRole) {
          throw new AdminRecoveryError(
            "The selected account is no longer an administrator in this organization.",
          );
        }

        const existingAccount = await transaction.user.findFirst({
          where: {
            organizationId: organization.id,
            email,
            id: { not: account.id },
          },
          select: { id: true },
        });
        if (existingAccount) {
          throw new AdminRecoveryError(
            "That email is already assigned to another account in this organization.",
          );
        }

        await transaction.user.update({
          where: {
            id_organizationId: {
              id: account.id,
              organizationId: organization.id,
            },
          },
          data: { email, passwordHash },
          select: { id: true },
        });

        const revokedSessions = await transaction.authSession.updateMany({
          where: {
            userId: account.id,
            organizationId: organization.id,
            revokedAt: null,
          },
          data: { revokedAt: changedAt },
        });

        await transaction.auditLog.create({
          data: {
            organizationId: organization.id,
            actorUserId: null,
            action: "admin.account_recovered",
            entityType: "User",
            entityId: account.id,
            metadata: {
              method: "local_cli",
              sessionsRevoked: revokedSessions.count,
            } satisfies Prisma.InputJsonObject,
          },
        });

        return { sessionsRevoked: revokedSessions.count };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new AdminRecoveryError(
          "That email is already assigned to another account in this organization.",
        );
      }
      throw error;
    }
  }
}
