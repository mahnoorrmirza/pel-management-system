import { Injectable } from "@nestjs/common";
import {
  OrganizationStatus,
  Prisma,
  UserStatus,
} from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { hashPassword, verifyPassword } from "../auth/password-hasher";
import {
  PERMISSION_CATALOG,
  SYSTEM_ROLE_DEFINITIONS,
  SYSTEM_ROLE_KEYS,
} from "../auth/rbac-catalog";
import { BootstrapAdminInput } from "./bootstrap-admin.config";

const ADMIN_ROLE_KEY = SYSTEM_ROLE_KEYS.ADMIN;
const ADMIN_ROLE_NAME = "Administrator";

export class BootstrapConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BootstrapConflictError";
  }
}

@Injectable()
export class BootstrapAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async provision(
    input: BootstrapAdminInput,
  ): Promise<{ changed: boolean; organizationSlug: string }> {
    let retryCount = 0;
    const runAttempt: () => Promise<{
      changed: boolean;
      organizationSlug: string;
    }> = () =>
      this.prisma
        .$transaction(
          async (transaction) => {
            const provision = async () => {
              let changed = false;
              let organizationCreated = false;
              let adminRoleCreated = false;
              let adminAccountCreated = false;
              let userRoleCreated = false;
              const createdRolePermissions: string[] = [];

              let organization = await transaction.organization.findUnique({
                where: { slug: input.organizationSlug },
                select: {
                  id: true,
                  name: true,
                  status: true,
                  deactivatedAt: true,
                },
              });

              if (organization) {
                if (
                  organization.name !== input.organizationName ||
                  organization.status !== OrganizationStatus.ACTIVE ||
                  organization.deactivatedAt !== null
                ) {
                  throw new BootstrapConflictError(
                    "The configured organization already exists but does not match an active organization.",
                  );
                }
              } else {
                organization = await transaction.organization.create({
                  data: {
                    name: input.organizationName,
                    slug: input.organizationSlug,
                  },
                  select: {
                    id: true,
                    name: true,
                    status: true,
                    deactivatedAt: true,
                  },
                });
                changed = true;
                organizationCreated = true;
              }

              const existingAccount = await transaction.user.findFirst({
                where: {
                  organizationId: organization.id,
                  email: input.adminEmail,
                },
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  passwordHash: true,
                  status: true,
                  deactivatedAt: true,
                },
              });

              if (existingAccount) {
                const passwordMatches = await verifyPassword(
                  existingAccount.passwordHash,
                  input.password,
                );
                if (
                  existingAccount.firstName !== input.adminFirstName ||
                  existingAccount.lastName !== input.adminLastName ||
                  existingAccount.status !== UserStatus.ACTIVE ||
                  existingAccount.deactivatedAt !== null ||
                  !passwordMatches
                ) {
                  throw new BootstrapConflictError(
                    "An account with the configured email already exists and was not changed.",
                  );
                }
              }

              let adminRole = await transaction.role.findUnique({
                where: {
                  organizationId_key: {
                    organizationId: organization.id,
                    key: ADMIN_ROLE_KEY,
                  },
                },
                select: {
                  id: true,
                  name: true,
                  isSystem: true,
                  deactivatedAt: true,
                },
              });

              if (adminRole) {
                if (
                  adminRole.name !== ADMIN_ROLE_NAME ||
                  !adminRole.isSystem ||
                  adminRole.deactivatedAt !== null
                ) {
                  throw new BootstrapConflictError(
                    "The organization has a conflicting or deactivated administrator role.",
                  );
                }
              } else {
                adminRole = await transaction.role.create({
                  data: {
                    organizationId: organization.id,
                    name: ADMIN_ROLE_NAME,
                    key: ADMIN_ROLE_KEY,
                    description: "Initial organization administrator role.",
                    isSystem: true,
                  },
                  select: {
                    id: true,
                    name: true,
                    isSystem: true,
                    deactivatedAt: true,
                  },
                });
                changed = true;
                adminRoleCreated = true;
              }

              const currentRoleMembers = await transaction.userRole.findMany({
                where: {
                  organizationId: organization.id,
                  roleId: adminRole.id,
                },
                select: { userId: true },
              });
              if (
                currentRoleMembers.some(
                  ({ userId }) => userId !== existingAccount?.id,
                )
              ) {
                throw new BootstrapConflictError(
                  "The administrator role is already assigned to another account; refusing to grant administrator permissions.",
                );
              }

              const permissions = await Promise.all(
                PERMISSION_CATALOG.map(async (permission) => {
                  const record = await transaction.permission.upsert({
                    where: { key: permission.key },
                    update: {},
                    create: {
                      key: permission.key,
                      name: permission.name,
                      description: permission.description,
                    },
                    select: { id: true },
                  });
                  return { ...permission, id: record.id };
                }),
              );
              const permissionIdByKey = new Map(
                permissions.map((permission) => [permission.key, permission.id]),
              );

              for (const permission of permissions) {
                const assignment = await transaction.rolePermission.findUnique({
                  where: {
                    roleId_permissionId: {
                      roleId: adminRole.id,
                      permissionId: permission.id,
                    },
                  },
                  select: { id: true },
                });

                if (!assignment) {
                  await transaction.rolePermission.create({
                    data: {
                      roleId: adminRole.id,
                      permissionId: permission.id,
                    },
                  });
                  changed = true;
                  createdRolePermissions.push(permission.key);
                }
              }

              for (const roleDefinition of SYSTEM_ROLE_DEFINITIONS) {
                if (roleDefinition.key === ADMIN_ROLE_KEY) {
                  continue;
                }

                let systemRole = await transaction.role.findUnique({
                  where: {
                    organizationId_key: {
                      organizationId: organization.id,
                      key: roleDefinition.key,
                    },
                  },
                  select: { id: true },
                });

                if (!systemRole) {
                  systemRole = await transaction.role.create({
                    data: {
                      organizationId: organization.id,
                      name: roleDefinition.name,
                      key: roleDefinition.key,
                      description: roleDefinition.description,
                      isSystem: true,
                    },
                    select: { id: true },
                  });
                  changed = true;
                }

                for (const permissionKey of roleDefinition.permissionKeys) {
                  const permissionId = permissionIdByKey.get(permissionKey);
                  if (!permissionId) continue;

                  const assignment =
                    await transaction.rolePermission.findUnique({
                      where: {
                        roleId_permissionId: {
                          roleId: systemRole.id,
                          permissionId,
                        },
                      },
                      select: { id: true },
                    });

                  if (!assignment) {
                    await transaction.rolePermission.create({
                      data: {
                        roleId: systemRole.id,
                        permissionId,
                      },
                    });
                    changed = true;
                  }
                }
              }

              let adminAccount = existingAccount;
              if (!adminAccount) {
                const passwordHash = await hashPassword(input.password);
                adminAccount = await transaction.user.create({
                  data: {
                    organizationId: organization.id,
                    email: input.adminEmail,
                    passwordHash,
                    firstName: input.adminFirstName,
                    lastName: input.adminLastName,
                    status: UserStatus.ACTIVE,
                  },
                  select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    passwordHash: true,
                    status: true,
                    deactivatedAt: true,
                  },
                });
                changed = true;
                adminAccountCreated = true;
              }

              const userRole = await transaction.userRole.findUnique({
                where: {
                  userId_roleId: {
                    userId: adminAccount.id,
                    roleId: adminRole.id,
                  },
                },
                select: { id: true },
              });

              if (!userRole) {
                await transaction.userRole.create({
                  data: {
                    organizationId: organization.id,
                    userId: adminAccount.id,
                    roleId: adminRole.id,
                  },
                });
                changed = true;
                userRoleCreated = true;
              }

              if (changed) {
                await transaction.auditLog.create({
                  data: {
                    organizationId: organization.id,
                    actorUserId: null,
                    action: adminAccountCreated
                      ? "bootstrap.admin_provisioned"
                      : "bootstrap.admin_reconciled",
                    entityType: "User",
                    entityId: adminAccount.id,
                    metadata: {
                      organizationCreated,
                      adminRoleCreated,
                      adminAccountCreated,
                      userRoleCreated,
                      createdRolePermissions,
                    } satisfies Prisma.InputJsonObject,
                  },
                });
              }

              return {
                changed,
                organizationSlug: input.organizationSlug,
              };
            };

            return provision();
          },
          {
            maxWait: 10_000,
            timeout: 30_000,
          },
        )
        .catch((error: unknown) => {
          const prismaErrorCode =
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            typeof error.code === "string"
              ? error.code
              : undefined;
          if (prismaErrorCode === "P2002" && retryCount < 3) {
            retryCount += 1;
            return runAttempt();
          }
          throw error;
        });

    return runAttempt();
  }
}
