import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { OrganizationStatus, UserStatus } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AuthErrorCode,
  ABSOLUTE_SESSION_LIMIT_MS,
  createAuthUnauthorizedPayload,
  isTokenExpiredError,
  SERVER_INACTIVITY_GRACE_MS,
  SLIDING_UPDATE_THRESHOLD_MS,
  UUID_PATTERN,
} from "../auth-error-codes";
import { ALLOW_PASSWORD_CHANGE_PENDING_KEY } from "../decorators/allow-password-change-pending.decorator";
import {
  AccessTokenPayload,
  RequestWithUser,
} from "../interfaces/authenticated-user.interface";
import { applyEmployeePermissionPolicy } from "../rbac-catalog";

@Injectable()
export class AuthenticationGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    @Optional() private readonly reflector?: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const authorization = request.headers.authorization;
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
        },
      );
    } catch (error: unknown) {
      if (isTokenExpiredError(error)) {
        throw new UnauthorizedException(
          createAuthUnauthorizedPayload(
            AuthErrorCode.TOKEN_EXPIRED,
            "Your access token expired.",
          ),
        );
      }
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
        revokedAt: null,
        expiresAt: { gt: now },
        user: {
          is: {
            status: UserStatus.ACTIVE,
            deactivatedAt: null,
            organization: {
              is: {
                status: OrganizationStatus.ACTIVE,
                deactivatedAt: null,
              },
            },
          },
        },
      },
      select: {
        id: true,
        createdAt: true,
        expiresAt: true,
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
          },
        },
      },
    });

    if (!session) {
      const failure = await this.classifyMissingSession(
        payload.jti,
        payload.sub,
        payload.organizationId,
        now,
      );
      throw new UnauthorizedException(failure);
    }

    if (session.createdAt instanceof Date) {
      const absoluteExpiryMs =
        session.createdAt.getTime() + ABSOLUTE_SESSION_LIMIT_MS;
      if (now.getTime() >= absoluteExpiryMs) {
        throw new UnauthorizedException(
          createAuthUnauthorizedPayload(
            AuthErrorCode.SESSION_ABSOLUTE_LIMIT,
            "Your 12-hour session has ended. Please sign in again.",
          ),
        );
      }

      if (typeof this.prisma.authSession.update === "function") {
        const nextExpiryMs = Math.min(
          now.getTime() + SERVER_INACTIVITY_GRACE_MS,
          absoluteExpiryMs,
        );
        const currentExpiryMs =
          session.expiresAt instanceof Date ? session.expiresAt.getTime() : 0;
        if (nextExpiryMs - currentExpiryMs > SLIDING_UPDATE_THRESHOLD_MS) {
          await this.prisma.authSession.update({
            where: { id: session.id },
            data: { expiresAt: new Date(nextExpiryMs) },
          });
        }
      }
    }

    if (session.user.mustChangePassword === true) {
      const allowPending =
        this.reflector?.getAllAndOverride<boolean>(
          ALLOW_PASSWORD_CHANGE_PENDING_KEY,
          [context.getHandler(), context.getClass()],
        ) ?? false;
      if (!allowPending) {
        throw new ForbiddenException(
          "Password change required before accessing this resource",
        );
      }
    }

    const userRoles = await this.prisma.userRole.findMany({
      where: {
        userId: session.user.id,
        organizationId: session.user.organizationId,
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
    const permissions = [
      ...new Set(
        userRoles.flatMap(({ role }) =>
          role.rolePermissions.map(({ permission }) => permission.key),
        ),
      ),
    ];

    request.user = {
      ...session.user,
      managerId: session.user.managerId ?? null,
      mustChangePassword: Boolean(session.user.mustChangePassword),
      roles,
      permissions: applyEmployeePermissionPolicy(roles, permissions),
      sessionId: session.id,
    };

    return true;
  }

  private async classifyMissingSession(
    sessionId: string,
    userId: string,
    organizationId: string,
    now: Date,
  ): Promise<{ errorCode: AuthErrorCode; message: string }> {
    const existing = await this.prisma.authSession.findFirst({
      where: { id: sessionId, userId, organizationId },
      select: {
        revokedAt: true,
        expiresAt: true,
        createdAt: true,
        user: {
          select: {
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
      !existing ||
      existing.revokedAt !== null ||
      !existing.user ||
      existing.user.status !== UserStatus.ACTIVE ||
      existing.user.deactivatedAt !== null ||
      !existing.user.organization ||
      existing.user.organization.status !== OrganizationStatus.ACTIVE ||
      existing.user.organization.deactivatedAt !== null
    ) {
      return createAuthUnauthorizedPayload(
        AuthErrorCode.SESSION_REVOKED,
        "Your session was ended. Please sign in again.",
      );
    }

    if (
      existing.createdAt instanceof Date &&
      now.getTime() >= existing.createdAt.getTime() + ABSOLUTE_SESSION_LIMIT_MS
    ) {
      return createAuthUnauthorizedPayload(
        AuthErrorCode.SESSION_ABSOLUTE_LIMIT,
        "Your 12-hour session has ended. Please sign in again.",
      );
    }

    if (
      existing.expiresAt instanceof Date &&
      now.getTime() >= existing.expiresAt.getTime()
    ) {
      return createAuthUnauthorizedPayload(
        AuthErrorCode.SESSION_IDLE_EXPIRED,
        "You were signed out after 30 minutes of inactivity. Please sign in again.",
      );
    }

    return createAuthUnauthorizedPayload(
      AuthErrorCode.SESSION_REVOKED,
      "Your session was ended. Please sign in again.",
    );
  }
}
