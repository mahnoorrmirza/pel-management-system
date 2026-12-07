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
import { hashPassword } from "../auth/password-hasher";
import { CreateEmployeeDto } from "./dto/create-employee.dto";
import { UpdateEmployeeProfileDto } from "./dto/update-employee-profile.dto";
import { UpdateEmployeeStatusDto } from "./dto/update-employee-status.dto";

const employeeSelect = {
  id: true,
  organizationId: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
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

@Injectable()
export class EmployeesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(organizationId: string) {
    const employees = await this.prisma.user.findMany({
      where: { organizationId },
      select: employeeSelect,
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    });

    return employees.map((employee) => this.toEmployeeResponse(employee));
  }

  async findOne(organizationId: string, employeeId: string) {
    const employee = await this.prisma.user.findFirst({
      where: { id: employeeId, organizationId },
      select: employeeSelect,
    });

    if (!employee) {
      throw new NotFoundException("Employee not found");
    }

    return this.toEmployeeResponse(employee);
  }

  async create(creator: AuthenticatedUser, dto: CreateEmployeeDto) {
    const roleIds = dto.roleIds ?? [];
    if (roleIds.length > 0) {
      const roles = await this.prisma.role.findMany({
        where: {
          id: { in: roleIds },
          organizationId: creator.organizationId,
          deactivatedAt: null,
        },
        select: { id: true },
      });

      if (roles.length !== roleIds.length) {
        throw new BadRequestException(
          "One or more roles are unavailable in this organization",
        );
      }
    }

    const passwordHash = await hashPassword(dto.password);

    try {
      const employee = await this.prisma.$transaction(async (transaction) => {
        const created = await transaction.user.create({
          data: {
            organizationId: creator.organizationId,
            email: dto.email,
            passwordHash,
            firstName: dto.firstName,
            lastName: dto.lastName,
            phone: dto.phone || null,
            status: "INVITED",
          },
          select: { id: true, organizationId: true },
        });

        if (roleIds.length > 0) {
          await transaction.userRole.createMany({
            data: roleIds.map((roleId) => ({
              organizationId: creator.organizationId,
              userId: created.id,
              roleId,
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
    const data: Prisma.UserUpdateInput = {};
    if (dto.email !== undefined) data.email = dto.email;
    if (dto.firstName !== undefined) data.firstName = dto.firstName;
    if (dto.lastName !== undefined) data.lastName = dto.lastName;
    if (dto.phone !== undefined) data.phone = dto.phone || null;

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

    const targetIsAdministrator = current.userRoles.some(
      ({ role }) => role.key === "admin",
    );
    const actorIsAdministrator = actor.roles.some(({ key }) => key === "admin");
    if (targetIsAdministrator && !actorIsAdministrator) {
      throw new ForbiddenException(
        "Only an administrator can update an administrator account",
      );
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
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
      select: { id: true, status: true },
    });
    if (!current) {
      throw new NotFoundException("Employee not found");
    }

    const changedAt = new Date();
    const employee = await this.prisma.$transaction(async (transaction) => {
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

  private toEmployeeResponse(employee: {
    userRoles: { role: { id: string; key: string; name: string } }[];
    id: string;
    organizationId: string;
    email: string;
    firstName: string;
    lastName: string;
    phone: string | null;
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
      status: employee.status,
      deactivatedAt: employee.deactivatedAt,
      lastLoginAt: employee.lastLoginAt,
      createdAt: employee.createdAt,
      updatedAt: employee.updatedAt,
      roles: employee.userRoles.map(({ role }) => role),
    };
  }
}
