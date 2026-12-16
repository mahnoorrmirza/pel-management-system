import { Injectable, Logger, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { randomBytes, randomUUID } from "node:crypto";
import { OrganizationStatus, UserStatus } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { LoginDto } from "./dto/login.dto";
import { hashPassword, verifyPassword } from "./password-hasher";
import {
  AccessTokenPayload,
  AuthenticatedUser,
} from "./interfaces/authenticated-user.interface";

const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password";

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
      const organization = await this.prisma.organization.findUnique({
        where: { slug: dto.organizationSlug },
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
      const expiresAt = new Date(issuedAt.getTime() + expiresIn * 1000);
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
    >,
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
