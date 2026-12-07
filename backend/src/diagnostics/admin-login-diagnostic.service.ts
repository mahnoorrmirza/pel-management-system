import { OrganizationStatus, UserStatus } from "../generated/prisma/client";
import type { PrismaClient } from "../generated/prisma/client";
import { verifyPassword } from "../auth/password-hasher";

export interface AdminLoginDiagnosticResult {
  organizationExists: boolean;
  organizationActive: boolean;
  userExistsInOrganization: boolean;
  userActive: boolean;
  userDeactivatedAtIsNull: boolean;
  hasOrganizationScopedAdminRole: boolean;
  passwordMatch?: boolean;
}

export interface OrganizationAdminSummary {
  email: string;
  status: UserStatus;
}

export class AdminLoginDiagnosticService {
  constructor(private readonly prisma: PrismaClient) {}

  async findOrganizationAdmins(
    organizationSlug: string,
  ): Promise<OrganizationAdminSummary[]> {
    const organization = await this.prisma.organization.findUnique({
      where: { slug: organizationSlug },
      select: { id: true },
    });

    if (!organization) {
      return [];
    }

    return this.prisma.user.findMany({
      where: {
        organizationId: organization.id,
        userRoles: {
          some: {
            organizationId: organization.id,
            role: {
              organizationId: organization.id,
              key: "admin",
            },
          },
        },
      },
      select: { email: true, status: true },
      orderBy: { email: "asc" },
    });
  }

  async diagnose(input: {
    email: string;
    organizationSlug: string;
    password?: string;
  }): Promise<AdminLoginDiagnosticResult> {
    const organization = await this.prisma.organization.findUnique({
      where: { slug: input.organizationSlug },
      select: { id: true, status: true, deactivatedAt: true },
    });

    if (!organization) {
      return {
        organizationExists: false,
        organizationActive: false,
        userExistsInOrganization: false,
        userActive: false,
        userDeactivatedAtIsNull: false,
        hasOrganizationScopedAdminRole: false,
        ...(input.password === undefined ? {} : { passwordMatch: false }),
      };
    }

    const user = await this.prisma.user.findFirst({
      where: {
        organizationId: organization.id,
        email: input.email,
      },
      select: {
        id: true,
        status: true,
        deactivatedAt: true,
      },
    });

    if (!user) {
      return {
        organizationExists: true,
        organizationActive:
          organization.status === OrganizationStatus.ACTIVE &&
          organization.deactivatedAt === null,
        userExistsInOrganization: false,
        userActive: false,
        userDeactivatedAtIsNull: false,
        hasOrganizationScopedAdminRole: false,
        ...(input.password === undefined ? {} : { passwordMatch: false }),
      };
    }

    const adminRole = await this.prisma.userRole.findFirst({
      where: {
        organizationId: organization.id,
        userId: user.id,
        role: {
          organizationId: organization.id,
          key: "admin",
        },
      },
      select: { id: true },
    });

    let passwordMatch: boolean | undefined;
    if (input.password !== undefined) {
      const passwordRecord = await this.prisma.user.findUnique({
        where: {
          id_organizationId: {
            id: user.id,
            organizationId: organization.id,
          },
        },
        select: { passwordHash: true },
      });
      passwordMatch =
        passwordRecord === null
          ? false
          : await verifyPassword(passwordRecord.passwordHash, input.password);
    }

    return {
      organizationExists: true,
      organizationActive:
        organization.status === OrganizationStatus.ACTIVE &&
        organization.deactivatedAt === null,
      userExistsInOrganization: true,
      userActive: user.status === UserStatus.ACTIVE,
      userDeactivatedAtIsNull: user.deactivatedAt === null,
      hasOrganizationScopedAdminRole: adminRole !== null,
      ...(passwordMatch === undefined ? {} : { passwordMatch }),
    };
  }
}
