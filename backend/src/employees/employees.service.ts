import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, UserStatus } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AccessScopeService } from "../auth/access-scope.service";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { hashPassword, verifyPassword } from "../auth/password-hasher";
import { SYSTEM_ROLE_KEYS } from "../auth/rbac-catalog";
import { CreateEmployeeDto } from "./dto/create-employee.dto";
import { SetTemporaryPasswordDto } from "./dto/set-temporary-password.dto";
import { UpdateEmployeeProfileDto } from "./dto/update-employee-profile.dto";
import { UpdateEmployeeRolesDto } from "./dto/update-employee-roles.dto";
import { UpdateEmployeeStatusDto } from "./dto/update-employee-status.dto";

const MAX_ADMINISTRATORS = 2;

const employeeSelect = {
  id: true,
  organizationId: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  jobTitle: true,
  department: true,
  joiningDate: true,
  managerId: true,
  mustChangePassword: true,
  status: true,
  deactivatedAt: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  userRoles: {
    select: {
      role: { select: { id: true, key: true, name: true } },
    },
  },
} satisfies Prisma.UserSelect;

const PROFILE_PHOTO_DATA_URL_PATTERN =
  /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_PROFILE_PHOTO_DATA_URL_LENGTH = 2_800_000;

const directorySelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  jobTitle: true,
  department: true,
  joiningDate: true,
  managerId: true,
  status: true,
  preferences: true,
  manager: {
    select: {
      id: true,
      organizationId: true,
      firstName: true,
      lastName: true,
      jobTitle: true,
      department: true,
      status: true,
      deactivatedAt: true,
    },
  },
  userRoles: {
    select: {
      role: { select: { id: true, key: true, name: true } },
    },
  },
} satisfies Prisma.UserSelect;

function extractProfilePhotoDataUrl(preferences: unknown): string | null {
  if (!preferences || typeof preferences !== "object" || Array.isArray(preferences)) {
    return null;
  }
  const raw = (preferences as Record<string, unknown>).profilePhotoDataUrl;
  if (
    typeof raw === "string" &&
    raw.length <= MAX_PROFILE_PHOTO_DATA_URL_LENGTH &&
    PROFILE_PHOTO_DATA_URL_PATTERN.test(raw)
  ) {
    return raw;
  }
  return null;
}

function isAdministrator(user: AuthenticatedUser): boolean {
  return user.roles.some((role) => role.key === SYSTEM_ROLE_KEYS.ADMIN);
}

function toDatabaseDate(value: string | null | undefined): Date | null {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: AccessScopeService,
  ) {}

  async list(actorOrOrganizationId: AuthenticatedUser | string) {
    const organizationId =
      typeof actorOrOrganizationId === "string"
        ? actorOrOrganizationId
        : actorOrOrganizationId.organizationId;
    const scopeWhere =
      typeof actorOrOrganizationId === "string"
        ? {}
        : await this.employeeScope(actorOrOrganizationId);
    const employees = await this.prisma.user.findMany({
      where: { organizationId, ...scopeWhere },
      select: employeeSelect,
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    });

    return employees.map((employee) => this.toEmployeeResponse(employee));
  }

  async listAssignable(
    actor: AuthenticatedUser,
    assignPermissionKey?: string,
  ) {
    const allowedAssignKeys = new Set([
      "tasks.assign",
      "students.assign",
      "leads.assign",
      "applications.assign",
    ]);
    const validKey =
      assignPermissionKey && allowedAssignKeys.has(assignPermissionKey)
        ? assignPermissionKey
        : undefined;

    let scopeWhere: Prisma.UserWhereInput = { id: actor.id };
    if (
      isAdministrator(actor) ||
      actor.permissions.includes("employees.view.all")
    ) {
      scopeWhere = {};
    } else if (validKey) {
      if (this.scope.canAssignOrgWide(actor, validKey)) {
        scopeWhere = {};
      } else if (actor.permissions.includes(validKey)) {
        const teamIds = await this.scope.getTeamUserIds(actor);
        scopeWhere = { id: { in: teamIds } };
      } else {
        scopeWhere = { id: actor.id };
      }
    } else if (
      actor.permissions.some((key) =>
        [
          "students.view.all",
          "leads.view.all",
          "applications.view.all",
          "tasks.view.all",
        ].includes(key),
      )
    ) {
      scopeWhere = {};
    } else if (
      actor.permissions.some((key) =>
        [
          "employees.view.team",
          "students.view.team",
          "leads.view.team",
          "applications.view.team",
          "tasks.view.team",
        ].includes(key),
      )
    ) {
      const teamIds = await this.scope.getTeamUserIds(actor);
      scopeWhere = { id: { in: teamIds } };
    }

    const employees = await this.prisma.user.findMany({
      where: {
        organizationId: actor.organizationId,
        status: UserStatus.ACTIVE,
        deactivatedAt: null,
        ...scopeWhere,
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        jobTitle: true,
        department: true,
        status: true,
      },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    });

    return employees;
  }

  async listDirectory(actor: AuthenticatedUser, search?: string) {
    const trimmed = search?.trim();
    const employees = await this.prisma.user.findMany({
      where: {
        organizationId: actor.organizationId,
        status: UserStatus.ACTIVE,
        deactivatedAt: null,
        ...(trimmed
          ? {
              OR: [
                { firstName: { contains: trimmed } },
                { lastName: { contains: trimmed } },
                { email: { contains: trimmed } },
                { jobTitle: { contains: trimmed } },
                { department: { contains: trimmed } },
              ],
            }
          : {}),
      },
      select: directorySelect,
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    });

    return employees.map((employee) =>
      this.toDirectoryResponse(employee, actor.organizationId),
    );
  }

  async findDirectoryProfile(actor: AuthenticatedUser, employeeId: string) {
    const employee = await this.prisma.user.findFirst({
      where: {
        id: employeeId,
        organizationId: actor.organizationId,
        status: UserStatus.ACTIVE,
        deactivatedAt: null,
      },
      select: {
        ...directorySelect,
        teamMembers: {
          where: {
            organizationId: actor.organizationId,
            status: UserStatus.ACTIVE,
            deactivatedAt: null,
          },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            jobTitle: true,
            department: true,
          },
          orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
        },
      },
    });

    if (!employee) {
      throw new NotFoundException("Employee not found");
    }

    return {
      ...this.toDirectoryResponse(employee, actor.organizationId),
      directReports: employee.teamMembers ?? [],
    };
  }

  async findOne(
    actorOrOrganizationId: AuthenticatedUser | string,
    employeeId: string,
  ) {
    const organizationId =
      typeof actorOrOrganizationId === "string"
        ? actorOrOrganizationId
        : actorOrOrganizationId.organizationId;
    const scopeWhere =
      typeof actorOrOrganizationId === "string"
        ? {}
        : await this.employeeScope(actorOrOrganizationId);
    const employee = await this.prisma.user.findFirst({
      where: { id: employeeId, organizationId, ...scopeWhere },
      select: employeeSelect,
    });

    if (!employee) {
      throw new NotFoundException("Employee not found");
    }

    return this.toEmployeeResponse(employee);
  }

  async create(creator: AuthenticatedUser, dto: CreateEmployeeDto) {
    const roles = await this.resolveAssignableRoles(creator, dto.roleIds ?? []);

    const passwordHash = await hashPassword(dto.password);

    try {
      const employee = await this.prisma.$transaction(async (transaction) => {
        if (dto.managerId) {
          await this.assertManagerAvailable(
            transaction,
            creator.organizationId,
            dto.managerId,
          );
        }

        if (roles.some((role) => role.key === SYSTEM_ROLE_KEYS.ADMIN)) {
          await this.assertAdministratorSlotAvailable(
            transaction,
            creator.organizationId,
          );
        }

        const created = await transaction.user.create({
          data: {
            organizationId: creator.organizationId,
            email: dto.email,
            passwordHash,
            firstName: dto.firstName,
            lastName: dto.lastName,
            phone: dto.phone || null,
            jobTitle: dto.jobTitle || null,
            department: dto.department || null,
            joiningDate: toDatabaseDate(dto.joiningDate),
            managerId: dto.managerId ?? null,
            mustChangePassword: true,
            status: "INVITED",
          },
          select: { id: true, organizationId: true },
        });

        if (roles.length > 0) {
          await transaction.userRole.createMany({
            data: roles.map((role) => ({
              organizationId: creator.organizationId,
              userId: created.id,
              roleId: role.id,
            })),
          });
        }

        await transaction.auditLog.create({
          data: {
            organizationId: creator.organizationId,
            actorUserId: creator.id,
            action: "employee.created",
            entityType: "User",
            entityId: created.id,
          },
        });

        return transaction.user.findFirstOrThrow({
          where: {
            id: created.id,
            organizationId: creator.organizationId,
          },
          select: employeeSelect,
        });
      });

      return this.toEmployeeResponse(employee);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException(
          "An employee with this email already exists in this organization",
        );
      }

      throw error;
    }
  }

  async updateProfile(
    actor: AuthenticatedUser,
    employeeId: string,
    dto: UpdateEmployeeProfileDto,
  ) {
    const data: Prisma.UserUncheckedUpdateInput = {};
    if (dto.email !== undefined) data.email = dto.email;
    if (dto.firstName !== undefined) data.firstName = dto.firstName;
    if (dto.lastName !== undefined) data.lastName = dto.lastName;
    if (dto.phone !== undefined) data.phone = dto.phone || null;
    if (dto.jobTitle !== undefined) data.jobTitle = dto.jobTitle || null;
    if (dto.department !== undefined) {
      data.department = dto.department || null;
    }
    if (dto.joiningDate !== undefined) {
      data.joiningDate = toDatabaseDate(dto.joiningDate);
    }
    if (dto.managerId !== undefined) {
      data.managerId = dto.managerId ?? null;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException(
        "Provide at least one profile field to update",
      );
    }

    const current = await this.prisma.user.findFirst({
      where: { id: employeeId, organizationId: actor.organizationId },
      select: {
        id: true,
        userRoles: {
          where: { organizationId: actor.organizationId },
          select: { role: { select: { key: true } } },
        },
      },
    });

    if (!current) {
      throw new NotFoundException("Employee not found");
    }

    const targetIsAdministrator = current.userRoles?.some(
      ({ role }) => role.key === "admin",
    );
    if (targetIsAdministrator && !isAdministrator(actor)) {
      throw new ForbiddenException(
        "Only an administrator can update an administrator account",
      );
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        if (dto.managerId) {
          await this.assertManagerAvailable(
            transaction,
            actor.organizationId,
            dto.managerId,
            employeeId,
          );
        }

        const updated = await transaction.user.update({
          where: {
            id_organizationId: {
              id: employeeId,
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
            action: "employee.profile_updated",
            entityType: "User",
            entityId: updated.id,
            metadata: {
              updatedFields: Object.keys(data),
            } satisfies Prisma.InputJsonObject,
          },
        });

        return this.toEmployeeResponse(
          await transaction.user.findFirstOrThrow({
            where: {
              id: updated.id,
              organizationId: actor.organizationId,
            },
            select: employeeSelect,
          }),
        );
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException(
          "An employee with this email already exists in this organization",
        );
      }

      throw error;
    }
  }

  async updateStatus(
    actor: AuthenticatedUser,
    employeeId: string,
    dto: UpdateEmployeeStatusDto,
  ) {
    if (actor.id === employeeId && dto.status === "DEACTIVATED") {
      throw new BadRequestException("You cannot deactivate your own account");
    }

    const current = await this.prisma.user.findFirst({
      where: { id: employeeId, organizationId: actor.organizationId },
      select: {
        id: true,
        status: true,
        userRoles: {
          where: { organizationId: actor.organizationId },
          select: { role: { select: { key: true } } },
        },
      },
    });
    if (!current) {
      throw new NotFoundException("Employee not found");
    }

    const targetIsAdministrator = current.userRoles?.some(
      ({ role }) => role.key === SYSTEM_ROLE_KEYS.ADMIN,
    );
    if (targetIsAdministrator && !isAdministrator(actor)) {
      throw new ForbiddenException(
        "Only an administrator can change an administrator account status",
      );
    }

    const changedAt = new Date();
    const employee = await this.prisma.$transaction(async (transaction) => {
      if (
        targetIsAdministrator &&
        dto.status === "DEACTIVATED" &&
        current.status === UserStatus.ACTIVE
      ) {
        await this.assertAnotherActiveAdministrator(
          transaction,
          actor.organizationId,
          employeeId,
        );
      }
      if (
        targetIsAdministrator &&
        current.status === UserStatus.DEACTIVATED &&
        dto.status !== "DEACTIVATED"
      ) {
        await this.assertAdministratorSlotAvailable(
          transaction,
          actor.organizationId,
          employeeId,
        );
      }

      const updated = await transaction.user.update({
        where: {
          id_organizationId: {
            id: employeeId,
            organizationId: actor.organizationId,
          },
        },
        data: {
          status: dto.status,
          deactivatedAt: dto.status === "DEACTIVATED" ? changedAt : null,
        },
        select: { id: true },
      });

      if (dto.status === "DEACTIVATED") {
        await transaction.authSession.updateMany({
          where: {
            userId: employeeId,
            organizationId: actor.organizationId,
            revokedAt: null,
          },
          data: { revokedAt: changedAt },
        });
      }

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action:
            dto.status === "ACTIVE"
              ? "employee.activated"
              : "employee.deactivated",
          entityType: "User",
          entityId: updated.id,
        },
      });

      return transaction.user.findFirstOrThrow({
        where: {
          id: updated.id,
          organizationId: actor.organizationId,
        },
        select: employeeSelect,
      });
    });

    return this.toEmployeeResponse(employee);
  }

  async setTemporaryPassword(
    actor: AuthenticatedUser,
    employeeId: string,
    dto: SetTemporaryPasswordDto,
  ) {
    const current = await this.prisma.user.findFirst({
      where: { id: employeeId, organizationId: actor.organizationId },
      select: {
        id: true,
        passwordHash: true,
        userRoles: {
          where: { organizationId: actor.organizationId },
          select: { role: { select: { key: true } } },
        },
      },
    });
    if (!current) {
      throw new NotFoundException("Employee not found");
    }

    const targetIsAdministrator = current.userRoles?.some(
      ({ role }) => role.key === SYSTEM_ROLE_KEYS.ADMIN,
    );
    if (targetIsAdministrator && !isAdministrator(actor)) {
      throw new ForbiddenException(
        "Only an administrator can reset an administrator password",
      );
    }

    if (await verifyPassword(current.passwordHash, dto.temporaryPassword)) {
      throw new BadRequestException(
        "Temporary password must differ from the current password",
      );
    }

    const passwordHash = await hashPassword(dto.temporaryPassword);
    const changedAt = new Date();
    const employee = await this.prisma.$transaction(async (transaction) => {
      await transaction.user.update({
        where: {
          id_organizationId: {
            id: employeeId,
            organizationId: actor.organizationId,
          },
        },
        data: {
          passwordHash,
          mustChangePassword: true,
        },
        select: { id: true },
      });

      await transaction.authSession.updateMany({
        where: {
          userId: employeeId,
          organizationId: actor.organizationId,
          revokedAt: null,
        },
        data: { revokedAt: changedAt },
      });

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "employee.temporary_password_set",
          entityType: "User",
          entityId: employeeId,
        },
      });

      return transaction.user.findFirstOrThrow({
        where: {
          id: employeeId,
          organizationId: actor.organizationId,
        },
        select: employeeSelect,
      });
    });

    return this.toEmployeeResponse(employee);
  }

  async updateRoles(
    actor: AuthenticatedUser,
    employeeId: string,
    dto: UpdateEmployeeRolesDto,
  ) {
    if (
      !isAdministrator(actor) &&
      !actor.permissions.includes("roles.manage")
    ) {
      throw new ForbiddenException(
        "Only administrators or role managers can assign roles",
      );
    }

    const current = await this.prisma.user.findFirst({
      where: { id: employeeId, organizationId: actor.organizationId },
      select: {
        id: true,
        status: true,
        userRoles: {
          where: { organizationId: actor.organizationId },
          select: { role: { select: { key: true } } },
        },
      },
    });
    if (!current) {
      throw new NotFoundException("Employee not found");
    }

    const targetIsAdministrator = current.userRoles?.some(
      ({ role }) => role.key === SYSTEM_ROLE_KEYS.ADMIN,
    );
    if (targetIsAdministrator && !isAdministrator(actor)) {
      throw new ForbiddenException(
        "Only an administrator can change an administrator role assignment",
      );
    }

    const roles = await this.resolveAssignableRoles(actor, dto.roleIds);
    const retainsAdministratorRole = roles.some(
      ({ key }) => key === SYSTEM_ROLE_KEYS.ADMIN,
    );
    const employee = await this.prisma.$transaction(async (transaction) => {
      if (
        targetIsAdministrator &&
        current.status === UserStatus.ACTIVE &&
        !retainsAdministratorRole
      ) {
        await this.assertAnotherActiveAdministrator(
          transaction,
          actor.organizationId,
          employeeId,
        );
      }
      if (
        retainsAdministratorRole &&
        !targetIsAdministrator &&
        current.status !== UserStatus.DEACTIVATED
      ) {
        await this.assertAdministratorSlotAvailable(
          transaction,
          actor.organizationId,
          employeeId,
        );
      }

      await transaction.userRole.deleteMany({
        where: {
          userId: employeeId,
          organizationId: actor.organizationId,
        },
      });

      if (roles.length > 0) {
        await transaction.userRole.createMany({
          data: roles.map((role) => ({
            organizationId: actor.organizationId,
            userId: employeeId,
            roleId: role.id,
          })),
        });
      }

      await transaction.auditLog.create({
        data: {
          organizationId: actor.organizationId,
          actorUserId: actor.id,
          action: "employee.roles_updated",
          entityType: "User",
          entityId: employeeId,
          metadata: {
            roleIds: roles.map((role) => role.id),
          } satisfies Prisma.InputJsonObject,
        },
      });

      return transaction.user.findFirstOrThrow({
        where: {
          id: employeeId,
          organizationId: actor.organizationId,
        },
        select: employeeSelect,
      });
    });

    return this.toEmployeeResponse(employee);
  }

  private async employeeScope(
    actor: AuthenticatedUser,
  ): Promise<Prisma.UserWhereInput> {
    if (
      isAdministrator(actor) ||
      actor.permissions.includes("employees.view.all")
    ) {
      return {};
    }
    if (actor.permissions.includes("employees.view.team")) {
      const teamIds = await this.scope.getTeamUserIds(actor);
      return { id: { in: teamIds } };
    }
    throw new ForbiddenException(
      "You do not have permission to view employee accounts",
    );
  }

  private async resolveAssignableRoles(
    actor: AuthenticatedUser,
    roleIds: string[],
  ): Promise<{ id: string; key: string; permissionKeys: string[] }[]> {
    if (roleIds.length === 0) {
      return [];
    }
    if (
      !isAdministrator(actor) &&
      !actor.permissions.includes("roles.manage")
    ) {
      throw new ForbiddenException(
        "You do not have permission to assign roles",
      );
    }

    const roles = await this.prisma.role.findMany({
      where: {
        id: { in: roleIds },
        organizationId: actor.organizationId,
        deactivatedAt: null,
      },
      select: {
        id: true,
        key: true,
        rolePermissions: {
          select: { permission: { select: { key: true } } },
        },
      },
    });
    if (roles.length !== roleIds.length) {
      throw new BadRequestException(
        "One or more roles are unavailable in this organization",
      );
    }

    if (!isAdministrator(actor)) {
      for (const role of roles) {
        if (role.key === SYSTEM_ROLE_KEYS.ADMIN) {
          throw new ForbiddenException(
            "Only an administrator can assign the administrator role",
          );
        }
        const missingPermission = role.rolePermissions.find(
          ({ permission }) => !actor.permissions.includes(permission.key),
        );
        if (missingPermission) {
          throw new ForbiddenException(
            "You cannot assign permissions you do not hold",
          );
        }
      }
    }

    return roles.map((role) => ({
      id: role.id,
      key: role.key,
      permissionKeys: role.rolePermissions.map(
        ({ permission }) => permission.key,
      ),
    }));
  }

  private async assertManagerAvailable(
    transaction: Prisma.TransactionClient,
    organizationId: string,
    managerId: string,
    employeeId?: string,
  ): Promise<void> {
    if (managerId === employeeId) {
      throw new BadRequestException("An employee cannot manage themselves");
    }

    const manager = await transaction.user.findFirst({
      where: {
        id: managerId,
        organizationId,
        status: UserStatus.ACTIVE,
        deactivatedAt: null,
      },
      select: { id: true },
    });
    if (!manager) {
      throw new BadRequestException(
        "Manager must be an active employee in this organization",
      );
    }

    const visited = new Set<string>();
    let currentId: string | null = managerId;
    while (currentId) {
      if (employeeId && currentId === employeeId) {
        throw new BadRequestException(
          "A manager assignment cannot create a hierarchy cycle",
        );
      }
      if (visited.has(currentId)) {
        throw new BadRequestException(
          "A manager assignment cannot create a hierarchy cycle",
        );
      }
      visited.add(currentId);
      const current: { managerId: string | null } | null =
        await transaction.user.findFirst({
          where: { id: currentId, organizationId },
          select: { managerId: true },
        });
      currentId = current?.managerId ?? null;
    }
  }

  private async assertAnotherActiveAdministrator(
    prisma: PrismaService | Prisma.TransactionClient,
    organizationId: string,
    employeeId: string,
  ): Promise<void> {
    const activeAdministratorCount = await prisma.userRole.count({
      where: {
        organizationId,
        role: { is: { key: SYSTEM_ROLE_KEYS.ADMIN, deactivatedAt: null } },
        user: {
          is: {
            id: { not: employeeId },
            status: UserStatus.ACTIVE,
            deactivatedAt: null,
          },
        },
      },
    });
    if (activeAdministratorCount === 0) {
      throw new BadRequestException(
        "At least one active administrator must remain",
      );
    }
  }

  private async assertAdministratorSlotAvailable(
    prisma: PrismaService | Prisma.TransactionClient,
    organizationId: string,
    excludeUserId?: string,
  ): Promise<void> {
    const administratorCount = await prisma.userRole.count({
      where: {
        organizationId,
        role: { is: { key: SYSTEM_ROLE_KEYS.ADMIN, deactivatedAt: null } },
        user: {
          is: {
            ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
            status: { not: UserStatus.DEACTIVATED },
            deactivatedAt: null,
          },
        },
      },
    });
    if (administratorCount >= MAX_ADMINISTRATORS) {
      throw new BadRequestException(
        `A maximum of ${MAX_ADMINISTRATORS} administrator accounts are allowed`,
      );
    }
  }

  private toEmployeeResponse(employee: {
    userRoles: { role: { id: string; key: string; name: string } }[];
    id: string;
    organizationId: string;
    email: string;
    firstName: string;
    lastName: string;
    phone: string | null;
    jobTitle: string | null;
    department: string | null;
    joiningDate: Date | null;
    managerId: string | null;
    mustChangePassword: boolean;
    status: string;
    deactivatedAt: Date | null;
    lastLoginAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: employee.id,
      organizationId: employee.organizationId,
      email: employee.email,
      firstName: employee.firstName,
      lastName: employee.lastName,
      phone: employee.phone,
      jobTitle: employee.jobTitle,
      department: employee.department,
      joiningDate: employee.joiningDate,
      managerId: employee.managerId,
      mustChangePassword: employee.mustChangePassword,
      status: employee.status,
      deactivatedAt: employee.deactivatedAt,
      lastLoginAt: employee.lastLoginAt,
      createdAt: employee.createdAt,
      updatedAt: employee.updatedAt,
      roles: employee.userRoles.map(({ role }) => role),
    };
  }

  private toDirectoryResponse(
    employee: {
      id: string;
      firstName: string;
      lastName: string;
      email: string;
      phone: string | null;
      jobTitle: string | null;
      department: string | null;
      joiningDate: Date | null;
      managerId: string | null;
      status: string;
      preferences: unknown;
      manager?: {
        id: string;
        organizationId?: string;
        firstName: string;
        lastName: string;
        jobTitle: string | null;
        department: string | null;
        status: string;
        deactivatedAt: Date | null;
      } | null;
      userRoles: { role: { id: string; key: string; name: string } }[];
    },
    actorOrganizationId: string,
  ) {
    const activeManager =
      employee.manager &&
      (!employee.manager.organizationId ||
        employee.manager.organizationId === actorOrganizationId) &&
      employee.manager.status === UserStatus.ACTIVE &&
      employee.manager.deactivatedAt === null
        ? {
            id: employee.manager.id,
            firstName: employee.manager.firstName,
            lastName: employee.manager.lastName,
            jobTitle: employee.manager.jobTitle,
            department: employee.manager.department,
          }
        : null;

    return {
      id: employee.id,
      firstName: employee.firstName,
      lastName: employee.lastName,
      email: employee.email,
      phone: employee.phone,
      jobTitle: employee.jobTitle,
      department: employee.department,
      joiningDate: employee.joiningDate,
      managerId: activeManager ? employee.managerId : null,
      manager: activeManager,
      status: employee.status,
      profilePhotoDataUrl: extractProfilePhotoDataUrl(employee.preferences),
      roles: employee.userRoles.map(({ role }) => role),
    };
  }
}
