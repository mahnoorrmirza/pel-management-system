import { Injectable } from "@nestjs/common";
import {
  OrganizationStatus,
  Prisma,
  UserStatus,
} from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { hashPassword, verifyPassword } from "../auth/password-hasher";
import { BootstrapAdminInput } from "./bootstrap-admin.config";

const ADMIN_ROLE_KEY = "admin";
const ADMIN_ROLE_NAME = "Administrator";
const REQUIRED_PERMISSIONS = [
  {
    key: "employees.view",
    name: "View employees",
    description: "View employee accounts in the organization.",
  },
  {
    key: "employees.manage",
    name: "Manage employees",
    description: "Create and manage employee accounts in the organization.",
  },
  {
    key: "students.view",
    name: "View students",
    description: "View student records in the organization.",
  },
  {
    key: "students.manage",
    name: "Manage students",
    description: "Create and update student records in the organization.",
  },
] as const;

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
        .$transaction(async (transaction) => {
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
              REQUIRED_PERMISSIONS.map(async (permission) => {
                const record = await transaction.permission.upsert({
                  where: { key: permission.key },
                  update: {},
                  create: permission,
                  select: { id: true },
                });
                return { ...permission, id: record.id };
              }),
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
        })
        .catch((error: unknown) => {
          if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2002" &&
            retryCount < 3
          ) {
            retryCount += 1;
            return runAttempt();
          }
          throw error;
        });

    return runAttempt();
  }
}
