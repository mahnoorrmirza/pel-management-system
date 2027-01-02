import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import {
  EMPLOYEE_FORBIDDEN_PERMISSIONS,
  isSystemRoleKey,
  PERMISSION_CATALOG,
  SYSTEM_ROLE_KEYS,
} from "../auth/rbac-catalog";
import { CreateRoleDto } from "./dto/create-role.dto";
import { UpdateRoleDto } from "./dto/update-role.dto";
import { UpdateRolePermissionsDto } from "./dto/update-role-permissions.dto";

const roleSelect = {
  id: true,
  organizationId: true,
  name: true,
  key: true,
  description: true,
  isSystem: true,
  deactivatedAt: true,
  createdAt: true,
  updatedAt: true,
  rolePermissions: {
    select: {
      permission: { select: { id: true, key: true, name: true } },
    },
  },
  _count: {
    select: { userRoles: true },
  },
} satisfies Prisma.RoleSelect;

function isAdministrator(user: AuthenticatedUser): boolean {
  return user.roles.some((role) => role.key === SYSTEM_ROLE_KEYS.ADMIN);
}

@Injectable()
export class RolesService {
  private readonly categoryByKey = new Map<string, string>(
    PERMISSION_CATALOG.map((item) => [item.key, item.category]),
  );

  constructor(private readonly prisma: PrismaService) {}

  async listPermissions() {
    const permissions = await this.prisma.permission.findMany({
      select: {
        id: true,
        key: true,
        name: true,
        description: true,
      },
      orderBy: { key: "asc" },
    });

    return permissions.map((permission) => ({
      ...permission,
      category: this.categoryByKey.get(permission.key) ?? "other",
    }));
  }

  async listRoles(organizationId: string) {
    const roles = await this.prisma.role.findMany({
      where: { organizationId },
      select: roleSelect,
      orderBy: [{ isSystem: "desc" }, { name: "asc" }],
    });

    return roles.map((role) => this.toRoleResponse(role));
  }

  async createRole(actor: AuthenticatedUser, dto: CreateRoleDto) {
    if (isSystemRoleKey(dto.key)) {
      throw new BadRequestException(
        `Role key '${dto.key}' is reserved for system roles`,
      );
    }

    const permissionKeys = dto.permissionKeys ?? [];
    const permissions = await this.resolvePermissions(actor, permissionKeys);

    try {
      const role = await this.prisma.$transaction(async (transaction) => {
        const created = await transaction.role.create({
          data: {
            organizationId: actor.organizationId,
            name: dto.name,
            key: dto.key,
            description: dto.description || null,
            isSystem: false,
          },
          select: { id: true },
        });

        if (permissions.length > 0) {
          await transaction.rolePermission.createMany({
            data: permissions.map((permission) => ({
              roleId: created.id,
              permissionId: permission.id,
            })),
          });
        }

        await transaction.auditLog.create({
          data: {
            organizationId: actor.organizationId,
            actorUserId: actor.id,
            action: "role.created",
            entityType: "Role",
            entityId: created.id,
            metadata: {
              key: dto.key,
              permissionCount: permissions.length,
            } satisfies Prisma.InputJsonObject,
          },
        });

        return transaction.role.findFirstOrThrow({
          where: { id: created.id, organizationId: actor.organizationId },
          select: roleSelect,
        });
      });

      return this.toRoleResponse(role);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException(
          "A role with this key already exists in this organization",
        );
      }
      throw error;
    }
  }

  async updateRole(
    actor: AuthenticatedUser,
    roleId: string,
    dto: UpdateRoleDto,
  ) {
    const data: Prisma.RoleUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.description !== undefined) {
      data.description = dto.description || null;
    }
    if (dto.deactivated !== undefined) {
      data.deactivatedAt = dto.deactivated ? new Date() : null;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException("Provide at least one role field to update");
    }

    const current = await this.prisma.role.findFirst({
      where: { id: roleId, organizationId: actor.organizationId },
      select: { id: true, key: true, isSystem: true },
    });
    if (!current) {
      throw new NotFoundException("Role not found");
    }

    if (current.isSystem) {
      if (dto.deactivated === true) {
        throw new BadRequestException("System roles cannot be deactivated");
      }
      if (!isAdministrator(actor)) {
        throw new ForbiddenException(
          "Only an administrator can update a system role",
        );
      }
    }

    const updated = await this.prisma.$transaction(async (transaction) => {
      await transaction.role.update({
        where: {
          id_organizationId: {
            id: roleId,
            organizationId: actor.organizationId,
          },
        },
        data,
        select: { id: true },
      });

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "role.updated",
          entityType: "Role",
          entityId: roleId,
          metadata: {
            updatedFields: Object.keys(data),
          } satisfies Prisma.InputJsonObject,
        },
      });

      return transaction.role.findFirstOrThrow({
        where: { id: roleId, organizationId: actor.organizationId },
        select: roleSelect,
      });
    });

    return this.toRoleResponse(updated);
  }

  async updateRolePermissions(
    actor: AuthenticatedUser,
    roleId: string,
    dto: UpdateRolePermissionsDto,
  ) {
    const current = await this.prisma.role.findFirst({
      where: { id: roleId, organizationId: actor.organizationId },
      select: { id: true, key: true, isSystem: true },
    });
    if (!current) {
      throw new NotFoundException("Role not found");
    }

    if (current.key === SYSTEM_ROLE_KEYS.ADMIN) {
      throw new ForbiddenException(
        "Administrator system role permissions cannot be modified",
      );
    }

    if (current.isSystem && !isAdministrator(actor)) {
      throw new ForbiddenException(
        "Only an administrator can modify system role permissions",
      );
    }

    if (
      current.isSystem &&
      current.key === SYSTEM_ROLE_KEYS.EMPLOYEE
    ) {
      const forbidden = dto.permissionKeys.filter((key) =>
        EMPLOYEE_FORBIDDEN_PERMISSIONS.includes(key),
      );
      if (forbidden.length > 0) {
        throw new BadRequestException(
          `The Employee system role cannot be granted management permissions: ${forbidden.join(", ")}`,
        );
      }
    }

    const permissions = await this.resolvePermissions(actor, dto.permissionKeys);

    const updated = await this.prisma.$transaction(async (transaction) => {
      await transaction.rolePermission.deleteMany({
        where: { roleId: current.id },
      });

      if (permissions.length > 0) {
        await transaction.rolePermission.createMany({
          data: permissions.map((permission) => ({
            roleId: current.id,
            permissionId: permission.id,
          })),
        });
      }

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "role.permissions_updated",
          entityType: "Role",
          entityId: current.id,
          metadata: {
            permissionKeys: permissions.map((permission) => permission.key),
          } satisfies Prisma.InputJsonObject,
        },
      });

      return transaction.role.findFirstOrThrow({
        where: { id: current.id, organizationId: actor.organizationId },
        select: roleSelect,
      });
    });

    return this.toRoleResponse(updated);
  }

  private async resolvePermissions(
    actor: AuthenticatedUser,
    permissionKeys: string[],
  ): Promise<{ id: string; key: string }[]> {
    if (permissionKeys.length === 0) {
      return [];
    }

    if (!isAdministrator(actor)) {
      const missingActorPermission = permissionKeys.find(
        (key) => !actor.permissions.includes(key),
      );
      if (missingActorPermission) {
        throw new ForbiddenException(
          "You cannot grant permissions you do not hold",
        );
      }
    }

    const records = await this.prisma.permission.findMany({
      where: { key: { in: permissionKeys } },
      select: { id: true, key: true },
    });

    if (records.length !== permissionKeys.length) {
      throw new BadRequestException("One or more permission keys are invalid");
    }

    return records;
  }

  private toRoleResponse(role: {
    id: string;
    organizationId: string;
    name: string;
    key: string;
    description: string | null;
    isSystem: boolean;
    deactivatedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    rolePermissions: {
      permission: { id: string; key: string; name: string };
    }[];
    _count: { userRoles: number };
  }) {
    return {
      id: role.id,
      organizationId: role.organizationId,
      name: role.name,
      key: role.key,
      description: role.description,
      isSystem: role.isSystem,
      deactivatedAt: role.deactivatedAt,
      createdAt: role.createdAt,
      updatedAt: role.updatedAt,
      memberCount: role._count.userRoles,
      permissions: role.rolePermissions.map(({ permission }) => permission.key),
    };
  }
}
