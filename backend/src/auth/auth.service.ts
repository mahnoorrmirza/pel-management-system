import {
  BadRequestException,
  Injectable,
  Logger,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { OrganizationStatus, UserStatus } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import {
  ABSOLUTE_SESSION_LIMIT_MS,
  AuthErrorCode,
  createAuthUnauthorizedPayload,
  SERVER_INACTIVITY_GRACE_MS,
  UUID_PATTERN,
} from "./auth-error-codes";
import { ActivateAccountDto } from "./dto/activate-account.dto";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { LoginDto } from "./dto/login.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { MailService } from "./mail.service";
import { hashPassword, verifyPassword } from "./password-hasher";
import {
  AccessTokenPayload,
  AuthenticatedUser,
} from "./interfaces/authenticated-user.interface";
import { stripForbiddenEmployeePermissions } from "./rbac-catalog";

const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password";
const DEFAULT_ORGANIZATION_SLUG = "pak-euro-links";
const PASSWORD_RESET_TTL_MINUTES = 30;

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
    @Optional() private readonly mailService?: MailService,
  ) {}

  async login(dto: LoginDto): Promise<{
    accessToken: string;
    tokenType: "Bearer";
    expiresIn: number;
    sessionExpiresAt: string;
    sessionAbsoluteExpiresAt: string;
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
        SERVER_INACTIVITY_GRACE_MS,
        ABSOLUTE_SESSION_LIMIT_MS,
      );
      const expiresAt = new Date(issuedAt.getTime() + sessionTtlMs);
      const sessionAbsoluteExpiresAt = new Date(
        issuedAt.getTime() + ABSOLUTE_SESSION_LIMIT_MS,
      );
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
        sessionExpiresAt: expiresAt.toISOString(),
        sessionAbsoluteExpiresAt: sessionAbsoluteExpiresAt.toISOString(),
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
    sessionExpiresAt: string;
    sessionAbsoluteExpiresAt: string;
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
      SERVER_INACTIVITY_GRACE_MS,
      ABSOLUTE_SESSION_LIMIT_MS,
    );
    const expiresAt = new Date(issuedAt.getTime() + sessionTtlMs);
    const sessionAbsoluteExpiresAt = new Date(
      issuedAt.getTime() + ABSOLUTE_SESSION_LIMIT_MS,
    );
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
      sessionExpiresAt: expiresAt.toISOString(),
      sessionAbsoluteExpiresAt: sessionAbsoluteExpiresAt.toISOString(),
      user,
    };
  }

  async refreshSession(authorization?: string): Promise<{
    accessToken: string;
    tokenType: "Bearer";
    expiresIn: number;
    sessionExpiresAt: string;
    sessionAbsoluteExpiresAt: string;
    user: Omit<AuthenticatedUser, "sessionId">;
  }> {
    const match =
      typeof authorization === "string"
        ? /^Bearer\s+([^\s]+)$/i.exec(authorization)
        : null;
    if (!match) {
      throw new UnauthorizedException(
        createAuthUnauthorizedPayload(
          AuthErrorCode.INVALID_TOKEN,
          "Authentication required. Please sign in again.",
        ),
      );
    }

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<AccessTokenPayload>(
        match[1],
        {
          secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
          algorithms: ["HS256"],
          issuer: "pak-euro-links-api",
          audience: "pak-euro-links-client",
          ignoreExpiration: true,
        },
      );
    } catch {
      throw new UnauthorizedException(
        createAuthUnauthorizedPayload(
          AuthErrorCode.INVALID_TOKEN,
          "Invalid authentication token. Please sign in again.",
        ),
      );
    }

    if (
      typeof payload.sub !== "string" ||
      typeof payload.organizationId !== "string" ||
      typeof payload.jti !== "string" ||
      !UUID_PATTERN.test(payload.sub) ||
      !UUID_PATTERN.test(payload.organizationId) ||
      !UUID_PATTERN.test(payload.jti)
    ) {
      throw new UnauthorizedException(
        createAuthUnauthorizedPayload(
          AuthErrorCode.INVALID_TOKEN,
          "Invalid authentication token. Please sign in again.",
        ),
      );
    }

    const now = new Date();
    const session = await this.prisma.authSession.findFirst({
      where: {
        id: payload.jti,
        userId: payload.sub,
        organizationId: payload.organizationId,
      },
      select: {
        id: true,
        createdAt: true,
        expiresAt: true,
        revokedAt: true,
        user: {
          select: {
            id: true,
            organizationId: true,
            email: true,
            firstName: true,
            lastName: true,
            phone: true,
            managerId: true,
            mustChangePassword: true,
            status: true,
            deactivatedAt: true,
            organization: {
              select: {
                status: true,
                deactivatedAt: true,
              },
            },
          },
        },
      },
    });

    if (
      !session ||
      session.revokedAt !== null ||
      !session.user ||
      session.user.status !== UserStatus.ACTIVE ||
      session.user.deactivatedAt !== null ||
      !session.user.organization ||
      session.user.organization.status !== OrganizationStatus.ACTIVE ||
      session.user.organization.deactivatedAt !== null
    ) {
      throw new UnauthorizedException(
        createAuthUnauthorizedPayload(
          AuthErrorCode.SESSION_REVOKED,
          "Your session was ended. Please sign in again.",
        ),
      );
    }

    const createdAtMs = session.createdAt.getTime();
    const absoluteExpiryMs = createdAtMs + ABSOLUTE_SESSION_LIMIT_MS;
    if (now.getTime() >= absoluteExpiryMs) {
      throw new UnauthorizedException(
        createAuthUnauthorizedPayload(
          AuthErrorCode.SESSION_ABSOLUTE_LIMIT,
          "Your 12-hour session has ended. Please sign in again.",
        ),
      );
    }

    if (now.getTime() >= session.expiresAt.getTime()) {
      throw new UnauthorizedException(
        createAuthUnauthorizedPayload(
          AuthErrorCode.SESSION_IDLE_EXPIRED,
          "You were signed out after 30 minutes of inactivity. Please sign in again.",
        ),
      );
    }

    const nextExpiresAt = new Date(
      Math.min(now.getTime() + SERVER_INACTIVITY_GRACE_MS, absoluteExpiryMs),
    );
    const updated = await this.prisma.authSession.updateMany({
      where: {
        id: session.id,
        userId: session.user.id,
        organizationId: session.user.organizationId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { expiresAt: nextExpiresAt },
    });

    if (updated.count !== 1) {
      throw new UnauthorizedException(
        createAuthUnauthorizedPayload(
          AuthErrorCode.SESSION_REVOKED,
          "Your session was ended. Please sign in again.",
        ),
      );
    }

    const expiresIn = this.config.getOrThrow<number>("JWT_ACCESS_TTL_SECONDS");
    const nextPayload: AccessTokenPayload = {
      sub: session.user.id,
      organizationId: session.user.organizationId,
      jti: session.id,
    };
    const accessToken = await this.jwtService.signAsync(nextPayload, {
      expiresIn,
      issuer: "pak-euro-links-api",
      audience: "pak-euro-links-client",
      algorithm: "HS256",
    });

    const user = await this.loadAuthenticatedUser(session.user);
    return {
      accessToken,
      tokenType: "Bearer",
      expiresIn,
      sessionExpiresAt: nextExpiresAt.toISOString(),
      sessionAbsoluteExpiresAt: new Date(absoluteExpiryMs).toISOString(),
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
      throw new BadRequestException("Current password is incorrect");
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

  async forgotPassword(dto: ForgotPasswordDto): Promise<{
    message: string;
    emailDeliveryConfigured: boolean;
  }> {
    const emailDeliveryConfigured = this.mailService
      ? this.mailService.getStatus().configured
      : Boolean(
          process.env.SMTP_HOST?.trim() &&
            process.env.SMTP_USER?.trim() &&
            process.env.SMTP_PASS?.trim() &&
            process.env.SMTP_FROM?.trim(),
        );
    const organizationSlug = this.resolveOrganizationSlug(dto.organizationSlug);

    if (!emailDeliveryConfigured || !this.mailService) {
      this.logger.log(
        JSON.stringify({
          event: "auth.forgot_password.requested",
          organizationSlug,
          emailDeliveryConfigured: false,
        }),
      );
      return {
        emailDeliveryConfigured: false,
        message:
          "If an account exists for this work email, automated password-reset email delivery is not yet enabled on this server. Please contact an administrator to receive a temporary password.",
      };
    }

    const organization = await this.prisma.organization.findUnique({
      where: { slug: organizationSlug },
      select: { id: true, status: true, deactivatedAt: true },
    });

    if (
      organization &&
      organization.status === OrganizationStatus.ACTIVE &&
      organization.deactivatedAt === null
    ) {
      const account = await this.prisma.user.findFirst({
        where: {
          organizationId: organization.id,
          email: dto.email.trim().toLowerCase(),
          status: UserStatus.ACTIVE,
          deactivatedAt: null,
        },
        select: { id: true, organizationId: true, email: true },
      });

      if (account) {
        const rawToken = randomBytes(32).toString("base64url");
        const tokenHash = createHash("sha256").update(rawToken).digest("hex");
        const now = new Date();
        const expiresAt = new Date(
          now.getTime() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000,
        );

        await this.prisma.$transaction(async (transaction) => {
          await transaction.passwordResetToken.updateMany({
            where: {
              organizationId: account.organizationId,
              userId: account.id,
              usedAt: null,
            },
            data: { usedAt: now },
          });
          await transaction.passwordResetToken.create({
            data: {
              organizationId: account.organizationId,
              userId: account.id,
              tokenHash,
              expiresAt,
            },
          });
          await transaction.auditLog.create({
            data: {
              organizationId: account.organizationId,
              actorUserId: account.id,
              action: "auth.password_reset_requested",
              entityType: "User",
              entityId: account.id,
            },
          });
        });

        const baseUrl = (
          this.config.get<string>("PASSWORD_RESET_URL_BASE") ||
          this.config.get<string>("FRONTEND_ORIGIN") ||
          ""
        ).replace(/\/+$/, "");
        const resetUrl = `${baseUrl}/?resetToken=${encodeURIComponent(rawToken)}`;

        try {
          await this.mailService.sendPasswordResetEmail(
            account.email,
            resetUrl,
            PASSWORD_RESET_TTL_MINUTES,
          );
        } catch (error) {
          this.logger.error(
            JSON.stringify({
              event: "auth.forgot_password.send_failed",
              errorName: error instanceof Error ? error.name : "UnknownError",
            }),
          );
          throw error;
        }
      }
    }

    return {
      emailDeliveryConfigured: true,
      message:
        "If an active account matches that work email, a password reset link has been sent.",
    };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ success: true }> {
    const tokenHash = createHash("sha256").update(dto.token.trim()).digest("hex");
    const now = new Date();

    const tokenRecord = await this.prisma.passwordResetToken.findFirst({
      where: {
        tokenHash,
        usedAt: null,
        expiresAt: { gt: now },
      },
      select: {
        id: true,
        organizationId: true,
        userId: true,
      },
    });

    if (!tokenRecord) {
      throw new UnauthorizedException("Invalid or expired password reset token");
    }

    const newPasswordHash = await hashPassword(dto.newPassword);

    await this.prisma.$transaction(async (transaction) => {
      const claimed = await transaction.passwordResetToken.updateMany({
        where: { id: tokenRecord.id, usedAt: null },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) {
        throw new UnauthorizedException("Invalid or expired password reset token");
      }

      await transaction.user.update({
        where: {
          id_organizationId: {
            id: tokenRecord.userId,
            organizationId: tokenRecord.organizationId,
          },
        },
        data: {
          passwordHash: newPasswordHash,
          mustChangePassword: false,
        },
      });
      await transaction.authSession.updateMany({
        where: {
          userId: tokenRecord.userId,
          organizationId: tokenRecord.organizationId,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });
      await transaction.auditLog.create({
        data: {
          organizationId: tokenRecord.organizationId,
          actorUserId: tokenRecord.userId,
          action: "auth.password_reset_completed",
          entityType: "User",
          entityId: tokenRecord.userId,
        },
      });
    });

    return { success: true };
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

    const roles = userRoles.map(({ role }) => ({
      id: role.id,
      key: role.key,
      name: role.name,
    }));
    const rawPermissions = [
      ...new Set(
        userRoles.flatMap(({ role }) =>
          role.rolePermissions.map(({ permission }) => permission.key),
        ),
      ),
    ];

    return {
      id: user.id,
      organizationId: user.organizationId,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      managerId: user.managerId ?? null,
      mustChangePassword: Boolean(user.mustChangePassword),
      roles,
      permissions: stripForbiddenEmployeePermissions(roles, rawPermissions),
    };
  }
}
