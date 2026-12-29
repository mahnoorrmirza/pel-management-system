import { ForbiddenException, Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "./interfaces/authenticated-user.interface";
import { SYSTEM_ROLE_KEYS } from "./rbac-catalog";

export type VisibilityScope = "all" | "team" | "assigned" | "created" | "none";

export type ScopedModule =
  | "students"
  | "leads"
  | "applications"
  | "tasks"
  | "employees";

@Injectable()
export class AccessScopeService {
  constructor(private readonly prisma: PrismaService) {}

  isAdministrator(user: AuthenticatedUser): boolean {
    return user.roles.some((role) => role.key === SYSTEM_ROLE_KEYS.ADMIN);
  }

  resolveScope(
    user: AuthenticatedUser,
    module: ScopedModule,
    operation: "view" | "update",
  ): VisibilityScope {
    if (this.isAdministrator(user)) {
      return "all";
    }

    if (module === "employees") {
      if (user.permissions.includes("employees.view.all")) return "all";
      if (user.permissions.includes("employees.view.team")) return "team";
      return "none";
    }

    const prefix = `${module}.${operation}`;
    if (user.permissions.includes(`${prefix}.all`)) return "all";
    if (user.permissions.includes(`${prefix}.team`)) return "team";
    if (user.permissions.includes(`${prefix}.assigned`)) return "assigned";
    if (user.permissions.includes(`${prefix}.created`)) return "created";
    return "none";
  }

  /**
   * Returns all user IDs in the actor's reporting subtree (including the actor).
   * Uses a cycle-safe breadth-first traversal over organization users.
   */
  async getTeamUserIds(user: AuthenticatedUser): Promise<string[]> {
    const members = await this.prisma.user.findMany({
      where: { organizationId: user.organizationId },
      select: { id: true, managerId: true },
    });

    const childrenByManager = new Map<string, string[]>();
    for (const member of members) {
      if (!member.managerId) continue;
      const list = childrenByManager.get(member.managerId) ?? [];
      list.push(member.id);
      childrenByManager.set(member.managerId, list);
    }

    const visited = new Set<string>([user.id]);
    const queue: string[] = [user.id];
    while (queue.length > 0) {
      const current = queue.shift()!;
      const reports = childrenByManager.get(current) ?? [];
      for (const reportId of reports) {
        if (!visited.has(reportId)) {
          visited.add(reportId);
          queue.push(reportId);
        }
      }
    }

    return Array.from(visited);
  }

  async buildRecordWhere(
    user: AuthenticatedUser,
    module: Exclude<ScopedModule, "employees">,
    operation: "view" | "update",
  ): Promise<Record<string, unknown>> {
    const scope = this.resolveScope(user, module, operation);
    if (scope === "all") {
      return {};
    }
    if (scope === "team") {
      const teamIds = await this.getTeamUserIds(user);
      return {
        OR: [
          { assignedEmployeeId: { in: teamIds } },
          { createdByUserId: { in: teamIds } },
        ],
      };
    }
    if (scope === "assigned") {
      return { assignedEmployeeId: user.id };
    }
    if (scope === "created") {
      return { createdByUserId: user.id };
    }
    throw new ForbiddenException(
      operation === "view"
        ? `You do not have permission to view ${module}.`
        : `You do not have permission to update ${module}.`,
    );
  }

  canAssignOrgWide(
    actor: AuthenticatedUser,
    assignPermissionKey: string,
  ): boolean {
    if (this.isAdministrator(actor)) {
      return true;
    }
    if (!actor.permissions.includes(assignPermissionKey)) {
      return false;
    }
    if (actor.permissions.includes("employees.view.all")) {
      return true;
    }
    const module = assignPermissionKey.split(".")[0];
    if (
      actor.permissions.includes(`${module}.view.all`) ||
      actor.permissions.includes(`${module}.update.all`)
    ) {
      return true;
    }
    // Employees explicitly granted `tasks.assign` without a team-scoped task role
    // can assign tasks to active peers in the same organization.
    if (
      assignPermissionKey === "tasks.assign" &&
      !actor.permissions.includes("tasks.view.team") &&
      !actor.permissions.includes("tasks.update.team")
    ) {
      return true;
    }
    return false;
  }

  async assertCanAssignTo(
    actor: AuthenticatedUser,
    targetEmployeeId: string,
    assignPermissionKey: string,
  ): Promise<void> {
    if (this.isAdministrator(actor) || targetEmployeeId === actor.id) {
      return;
    }
    if (!actor.permissions.includes(assignPermissionKey)) {
      throw new ForbiddenException(
        "You do not have permission to assign records to other team members.",
      );
    }
    if (this.canAssignOrgWide(actor, assignPermissionKey)) {
      return;
    }
    const teamIds = await this.getTeamUserIds(actor);
    if (!teamIds.includes(targetEmployeeId)) {
      throw new ForbiddenException(
        "You can only assign records within your reporting team.",
      );
    }
  }
}
