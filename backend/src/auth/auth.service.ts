import {
  BadRequestException,
  Injectable,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { randomBytes, randomUUID } from "node:crypto";
import { OrganizationStatus, UserStatus } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { ActivateAccountDto } from "./dto/activate-account.dto";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { LoginDto } from "./dto/login.dto";
import { hashPassword, verifyPassword } from "./password-hasher";
import {
  AccessTokenPayload,
  AuthenticatedUser,
} from "./interfaces/authenticated-user.interface";

const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password";
const DEFAULT_ORGANIZATION_SLUG = "pak-euro-links";
const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;
const ABSOLUTE_SESSION_LIMIT_MS = 12 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly dummyPasswordHash = hashPassword(
    randomBytes(32).toString("base64url"),
  );

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async login(dto: LoginDto): Promise<{
    accessToken: string;
    tokenType: "Bearer";
    expiresIn: number;
    user: Omit<AuthenticatedUser, "sessionId">;
  }> {
    let stage = "organization_lookup";
    try {
      const organizationSlug = this.resolveOrganizationSlug(
        dto.organizationSlug,
      );
      const organization = await this.prisma.organization.findUnique({
        where: { slug: organizationSlug },
        select: { id: true, status: true, deactivatedAt: true },
      });
      if (!organization) {
        await verifyPassword(await this.dummyPasswordHash, dto.password);
        this.logLoginDenial("organization_not_found", "organization_lookup");
        throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
      }

      stage = "account_lookup";
      const account = await this.prisma.user.findFirst({
        where: {
          organizationId: organization.id,
          email: dto.email,
        },
        select: {
          id: true,
          organizationId: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          managerId: true,
          mustChangePassword: true,
          passwordHash: true,
          status: true,
          deactivatedAt: true,
        },
      });

      if (!account) {
        await verifyPassword(await this.dummyPasswordHash, dto.password);
        this.logLoginDenial("account_not_found", "account_lookup");
        throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
      }

      stage = "credential_validation";
      const passwordMatches = await verifyPassword(
        account.passwordHash,
        dto.password,
      );
      if (!passwordMatches) {
        this.logLoginDenial("password_mismatch", "credential_validation");
        throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
      }
      if (account.status !== UserStatus.ACTIVE) {
        this.logLoginDenial(
          account.status === UserStatus.DEACTIVATED
            ? "account_deactivated"
            : "account_inactive",
          "credential_validation",
        );
        throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
      }
      if (account.deactivatedAt !== null) {
        this.logLoginDenial("account_deactivated", "credential_validation");
        throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
      }
      if (organization.status !== OrganizationStatus.ACTIVE) {
        this.logLoginDenial(
          organization.status === OrganizationStatus.DEACTIVATED
            ? "organization_deactivated"
            : "organization_inactive",
          "credential_validation",
        );
        throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
      }
      if (organization.deactivatedAt !== null) {
        this.logLoginDenial(
          "organization_deactivated",
          "credential_validation",
        );
        throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
      }

      stage = "jwt_sign";
      const expiresIn = this.config.getOrThrow<number>(
        "JWT_ACCESS_TTL_SECONDS",
      );
      const sessionId = randomUUID();
      const issuedAt = new Date();
      const sessionTtlMs = Math.min(
        expiresIn * 1000,
        INACTIVITY_TIMEOUT_MS,
        ABSOLUTE_SESSION_LIMIT_MS,
      );
      const expiresAt = new Date(issuedAt.getTime() + sessionTtlMs);
      const payload: AccessTokenPayload = {
        sub: account.id,
        organizationId: account.organizationId,
        jti: sessionId,
      };
      const accessToken = await this.jwtService.signAsync(payload, {
        expiresIn,
        issuer: "pak-euro-links-api",
        audience: "pak-euro-links-client",
        algorithm: "HS256",
      });

      stage = "session_transaction";
      await this.prisma.$transaction(async (transaction) => {
        await transaction.authSession.create({
          data: {
            id: sessionId,
            organizationId: account.organizationId,
            userId: account.id,
            expiresAt,
          },
        });
        await transaction.user.update({
          where: {
            id_organizationId: {
              id: account.id,
              organizationId: account.organizationId,
            },
          },
          data: { lastLoginAt: issuedAt },
        });
        await transaction.auditLog.create({
          data: {
            organizationId: account.organizationId,
            actorUserId: account.id,
            action: "auth.login",
            entityType: "User",
            entityId: account.id,
          },
        });
      });

      stage = "authenticated_profile_lookup";
      const user = await this.loadAuthenticatedUser(account);
      return {
        accessToken,
        tokenType: "Bearer",
        expiresIn,
        user,
      };
    } catch (error: unknown) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      const prismaError =
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        typeof error.code === "string"
          ? error.code
          : undefined;
      this.logger.error(
        JSON.stringify({
          event: "auth.login.failed",
          stage,
          errorName: error instanceof Error ? error.name : "UnknownError",
          errorCode: prismaError,
          message:
            error instanceof Error ? error.message : "Unhandled exception",
        }),
      );
      throw error;
    }
  }

  async logout(user: AuthenticatedUser): Promise<{ success: true }> {
    const revokedAt = new Date();
    await this.prisma.$transaction(async (transaction) => {
      await transaction.authSession.updateMany({
        where: {
          id: user.sessionId,
          userId: user.id,
          organizationId: user.organizationId,
          revokedAt: null,
        },
        data: { revokedAt },
      });
      await transaction.auditLog.create({
        data: {
          organizationId: user.organizationId,
          actorUserId: user.id,
          action: "auth.logout",
          entityType: "User",
          entityId: user.id,
        },
      });
    });

    return { success: true };
  }

  profile(user: AuthenticatedUser): Omit<AuthenticatedUser, "sessionId"> {
    const { sessionId: _sessionId, ...profile } = user;
    return profile;
  }

  async activateAccount(dto: ActivateAccountDto): Promise<{
    accessToken: string;
    tokenType: "Bearer";
    expiresIn: number;
    user: Omit<AuthenticatedUser, "sessionId">;
  }> {
    const organizationSlug = this.resolveOrganizationSlug(dto.organizationSlug);
    const organization = await this.prisma.organization.findUnique({
      where: { slug: organizationSlug },
      select: { id: true, status: true, deactivatedAt: true },
    });
    if (
      !organization ||
      organization.status !== OrganizationStatus.ACTIVE ||
      organization.deactivatedAt !== null
    ) {
      await verifyPassword(await this.dummyPasswordHash, dto.temporaryPassword);
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    const account = await this.prisma.user.findFirst({
      where: {
        organizationId: organization.id,
        email: dto.email,
      },
      select: {
        id: true,
        organizationId: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        managerId: true,
        mustChangePassword: true,
        passwordHash: true,
        status: true,
        deactivatedAt: true,
      },
    });
    if (!account) {
      await verifyPassword(await this.dummyPasswordHash, dto.temporaryPassword);
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    const passwordMatches = await verifyPassword(
      account.passwordHash,
      dto.temporaryPassword,
    );
    if (
      !passwordMatches ||
      account.deactivatedAt !== null ||
      account.status === UserStatus.DEACTIVATED ||
      (account.status !== UserStatus.INVITED && !account.mustChangePassword)
    ) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    if (dto.newPassword === dto.temporaryPassword) {
      throw new BadRequestException(
        "New password must differ from the temporary password",
      );
    }

    const newPasswordHash = await hashPassword(dto.newPassword);
    const expiresIn = this.config.getOrThrow<number>(
      "JWT_ACCESS_TTL_SECONDS",
    );
    const sessionId = randomUUID();
    const issuedAt = new Date();
    const sessionTtlMs = Math.min(
      expiresIn * 1000,
      INACTIVITY_TIMEOUT_MS,
      ABSOLUTE_SESSION_LIMIT_MS,
    );
    const expiresAt = new Date(issuedAt.getTime() + sessionTtlMs);
    const payload: AccessTokenPayload = {
      sub: account.id,
      organizationId: account.organizationId,
      jti: sessionId,
    };
    const accessToken = await this.jwtService.signAsync(payload, {
      expiresIn,
      issuer: "pak-euro-links-api",
      audience: "pak-euro-links-client",
      algorithm: "HS256",
    });

    await this.prisma.$transaction(async (transaction) => {
      await transaction.user.update({
        where: {
          id_organizationId: {
            id: account.id,
            organizationId: account.organizationId,
          },
        },
        data: {
          passwordHash: newPasswordHash,
          status: UserStatus.ACTIVE,
          mustChangePassword: false,
          lastLoginAt: issuedAt,
        },
      });
      await transaction.authSession.updateMany({
        where: {
          userId: account.id,
          organizationId: account.organizationId,
          revokedAt: null,
        },
        data: { revokedAt: issuedAt },
      });
      await transaction.authSession.create({
        data: {
          id: sessionId,
          organizationId: account.organizationId,
          userId: account.id,
          expiresAt,
        },
      });
      await transaction.auditLog.create({
        data: {
          organizationId: account.organizationId,
          actorUserId: account.id,
          action: "auth.account_activated",
          entityType: "User",
          entityId: account.id,
        },
      });
    });

    const user = await this.loadAuthenticatedUser({
      ...account,
      mustChangePassword: false,
    });
    return {
      accessToken,
      tokenType: "Bearer",
      expiresIn,
      user,
    };
  }

  async changePassword(
    actor: AuthenticatedUser,
    dto: ChangePasswordDto,
  ): Promise<{ success: true }> {
    const account = await this.prisma.user.findFirst({
      where: {
        id: actor.id,
        organizationId: actor.organizationId,
        status: UserStatus.ACTIVE,
        deactivatedAt: null,
      },
      select: { id: true, passwordHash: true },
    });
    if (!account) {
      throw new UnauthorizedException("Unauthorized");
    }

    const currentMatches = await verifyPassword(
      account.passwordHash,
      dto.currentPassword,
    );
    if (!currentMatches) {
      throw new UnauthorizedException("Current password is incorrect");
    }

    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException(
        "New password must differ from your current password",
      );
    }

    const newPasswordHash = await hashPassword(dto.newPassword);
    const changedAt = new Date();
    await this.prisma.$transaction(async (transaction) => {
      await transaction.user.update({
        where: {
          id_organizationId: {
            id: actor.id,
            organizationId: actor.organizationId,
          },
        },
        data: {
          passwordHash: newPasswordHash,
          mustChangePassword: false,
        },
      });
      await transaction.authSession.updateMany({
        where: {
          userId: actor.id,
          organizationId: actor.organizationId,
          id: { not: actor.sessionId },
          revokedAt: null,
        },
        data: { revokedAt: changedAt },
      });
      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "auth.password_changed",
          entityType: "User",
          entityId: actor.id,
        },
      });
    });

    return { success: true };
  }

  forgotPassword(dto: ForgotPasswordDto): {
    message: string;
    emailDeliveryConfigured: boolean;
  } {
    const emailDeliveryConfigured = Boolean(
      process.env.SMTP_HOST?.trim() &&
        process.env.SMTP_USER?.trim() &&
        process.env.SMTP_PASS?.trim(),
    );
    this.logger.log(
      JSON.stringify({
        event: "auth.forgot_password.requested",
        organizationSlug: this.resolveOrganizationSlug(dto.organizationSlug),
        emailDeliveryConfigured,
      }),
    );
    return {
      emailDeliveryConfigured,
      message:
        "If an account exists for this work email, automated password-reset email delivery is not yet enabled on this server. Please contact an administrator to receive a temporary password.",
    };
  }

  private resolveOrganizationSlug(slug?: string): string {
    return (
      slug?.trim().toLowerCase() ||
      process.env.BOOTSTRAP_ORGANIZATION_SLUG?.trim().toLowerCase() ||
      DEFAULT_ORGANIZATION_SLUG
    );
  }

  private logLoginDenial(
    reason: string,
    stage: "organization_lookup" | "account_lookup" | "credential_validation",
  ): void {
    this.logger.warn(
      JSON.stringify({
        event: "auth.login.denied",
        stage,
        reason,
      }),
    );
  }

  private async loadAuthenticatedUser(
    user: Pick<
      AuthenticatedUser,
      "id" | "organizationId" | "email" | "firstName" | "lastName" | "phone"
    > & {
      managerId?: string | null;
      mustChangePassword?: boolean;
    },
  ): Promise<Omit<AuthenticatedUser, "sessionId">> {
    const userRoles = await this.prisma.userRole.findMany({
      where: {
        userId: user.id,
        organizationId: user.organizationId,
        role: { is: { deactivatedAt: null } },
      },
      select: {
        role: {
          select: {
            id: true,
            key: true,
            name: true,
            rolePermissions: {
              select: { permission: { select: { key: true } } },
            },
          },
        },
      },
    });

    return {
      id: user.id,
      organizationId: user.organizationId,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      managerId: user.managerId ?? null,
      mustChangePassword: Boolean(user.mustChangePassword),
      roles: userRoles.map(({ role }) => ({
        id: role.id,
        key: role.key,
        name: role.name,
      })),
      permissions: [
        ...new Set(
          userRoles.flatMap(({ role }) =>
            role.rolePermissions.map(({ permission }) => permission.key),
          ),
        ),
      ],
    };
  }
}
