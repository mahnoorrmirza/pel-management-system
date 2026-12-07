import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { OrganizationStatus, UserStatus } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import {
  AccessTokenPayload,
  RequestWithUser,
} from "../interfaces/authenticated-user.interface";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class AuthenticationGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const authorization = request.headers.authorization;
    const match =
      typeof authorization === "string"
        ? /^Bearer\s+([^\s]+)$/i.exec(authorization)
        : null;

    if (!match) {
      throw new UnauthorizedException("Unauthorized");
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
    } catch {
      throw new UnauthorizedException("Unauthorized");
    }

    if (
      typeof payload.sub !== "string" ||
      typeof payload.organizationId !== "string" ||
      typeof payload.jti !== "string" ||
      !UUID_PATTERN.test(payload.sub) ||
      !UUID_PATTERN.test(payload.organizationId) ||
      !UUID_PATTERN.test(payload.jti)
    ) {
      throw new UnauthorizedException("Unauthorized");
    }

    const session = await this.prisma.authSession.findFirst({
      where: {
        id: payload.jti,
        userId: payload.sub,
        organizationId: payload.organizationId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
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
        user: {
          select: {
            id: true,
            organizationId: true,
            email: true,
            firstName: true,
            lastName: true,
            phone: true,
          },
        },
      },
    });

    if (!session) {
      throw new UnauthorizedException("Unauthorized");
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
      roles,
      permissions,
      sessionId: session.id,
    };

    return true;
  }
}
