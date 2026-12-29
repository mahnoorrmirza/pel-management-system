import { Injectable } from "@nestjs/common";
import { Prisma } from "../generated/prisma/client";
import { AccessScopeService } from "../auth/access-scope.service";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { isMissingDocumentArchiveColumnError } from "../common/prisma-schema-compat";
import { PrismaService } from "../prisma/prisma.service";

export interface GlobalSearchResultItem {
  id: string;
  type: "student" | "lead" | "application" | "document" | "task" | "employee";
  title: string;
  subtitle: string;
  badge: string;
}

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: AccessScopeService,
  ) {}

  async search(actor: AuthenticatedUser, rawQuery: string) {
    const q = rawQuery.trim();
    if (q.length < 2) {
      return { query: q, results: [] as GlobalSearchResultItem[] };
    }

    const isAdmin = this.scope.isAdministrator(actor);
    const results: GlobalSearchResultItem[] = [];
    const tasks: Promise<void>[] = [];

    if (isAdmin || actor.permissions.includes("students.view")) {
      tasks.push(
        (async () => {
          const scope = await this.safeScope(actor, "students");
          if (!scope) return;
          const items = await this.prisma.student.findMany({
            where: {
              organizationId: actor.organizationId,
              archivedAt: null,
              ...(scope as Prisma.StudentWhereInput),
              OR: [
                { fullName: { contains: q } },
                { reference: { contains: q } },
                { email: { contains: q } },
                { phone: { contains: q } },
              ],
            },
            take: 6,
            select: { id: true, reference: true, fullName: true, intendedDestination: true, status: true },
          });
          for (const item of items) {
            results.push({
              id: item.id,
              type: "student",
              title: item.fullName,
              subtitle: `${item.reference} · ${item.intendedDestination}`,
              badge: String(item.status),
            });
          }
        })(),
      );
    }

    if (isAdmin || actor.permissions.includes("leads.view")) {
      tasks.push(
        (async () => {
          const scope = await this.safeScope(actor, "leads");
          if (!scope) return;
          const items = await this.prisma.lead.findMany({
            where: {
              organizationId: actor.organizationId,
              archivedAt: null,
              ...(scope as Prisma.LeadWhereInput),
              OR: [
                { fullName: { contains: q } },
                { reference: { contains: q } },
                { email: { contains: q } },
                { phone: { contains: q } },
              ],
            },
            take: 6,
            select: { id: true, reference: true, fullName: true, source: true, status: true },
          });
          for (const item of items) {
            results.push({
              id: item.id,
              type: "lead",
              title: item.fullName,
              subtitle: `${item.reference} · ${item.source}`,
              badge: item.status,
            });
          }
        })(),
      );
    }

    if (isAdmin || actor.permissions.includes("applications.view")) {
      tasks.push(
        (async () => {
          const scope = await this.safeScope(actor, "applications");
          if (!scope) return;
          const items = await this.prisma.application.findMany({
            where: {
              organizationId: actor.organizationId,
              archivedAt: null,
              ...(scope as Prisma.ApplicationWhereInput),
              OR: [
                { reference: { contains: q } },
                { university: { contains: q } },
                { program: { contains: q } },
                { student: { fullName: { contains: q } } },
              ],
            },
            take: 6,
            select: {
              id: true,
              reference: true,
              university: true,
              program: true,
              status: true,
              student: { select: { fullName: true } },
            },
          });
          for (const item of items) {
            results.push({
              id: item.id,
              type: "application",
              title: `${item.university} — ${item.program}`,
              subtitle: `${item.reference} · ${item.student.fullName}`,
              badge: item.status,
            });
          }
        })(),
      );
    }

    if (isAdmin || actor.permissions.includes("documents.view")) {
      tasks.push(
        (async () => {
          const studentScope = await this.safeScope(actor, "students");
          if (!studentScope) return;
          const baseDocWhere: Prisma.DocumentWhereInput = {
            organizationId: actor.organizationId,
            student: {
              archivedAt: null,
              ...(studentScope as Prisma.StudentWhereInput),
            },
            OR: [
              { originalName: { contains: q } },
              { category: { contains: q } },
            ],
          };
          const docSelect = {
            id: true,
            originalName: true,
            category: true,
            status: true,
            student: { select: { fullName: true } },
          } satisfies Prisma.DocumentSelect;

          let items;
          try {
            items = await this.prisma.document.findMany({
              where: { ...baseDocWhere, archivedAt: null },
              take: 6,
              select: docSelect,
            });
          } catch (error) {
            if (!isMissingDocumentArchiveColumnError(error)) {
              throw error;
            }
            items = await this.prisma.document.findMany({
              where: baseDocWhere,
              take: 6,
              select: docSelect,
            });
          }
          for (const item of items) {
            results.push({
              id: item.id,
              type: "document",
              title: item.originalName,
              subtitle: `${item.category} · ${item.student.fullName}`,
              badge: String(item.status),
            });
          }
        })(),
      );
    }

    if (isAdmin || actor.permissions.includes("tasks.view")) {
      tasks.push(
        (async () => {
          const scope = await this.safeScope(actor, "tasks");
          if (!scope) return;
          const items = await this.prisma.task.findMany({
            where: {
              organizationId: actor.organizationId,
              archivedAt: null,
              ...(scope as Prisma.TaskWhereInput),
              OR: [
                { title: { contains: q } },
                { category: { contains: q } },
              ],
            },
            take: 6,
            select: { id: true, title: true, category: true, status: true },
          });
          for (const item of items) {
            results.push({
              id: item.id,
              type: "task",
              title: item.title,
              subtitle: item.category,
              badge: String(item.status),
            });
          }
        })(),
      );
    }

    if (isAdmin || actor.permissions.includes("employees.view")) {
      tasks.push(
        (async () => {
          const empScope = this.scope.resolveScope(actor, "employees", "view");
          if (empScope === "none") return;
          const teamIds = empScope === "team" ? await this.scope.getTeamUserIds(actor) : null;
          const items = await this.prisma.user.findMany({
            where: {
              organizationId: actor.organizationId,
              ...(teamIds ? { id: { in: teamIds } } : {}),
              OR: [
                { firstName: { contains: q } },
                { lastName: { contains: q } },
                { email: { contains: q } },
              ],
            },
            take: 6,
            select: { id: true, firstName: true, lastName: true, email: true, status: true },
          });
          for (const item of items) {
            results.push({
              id: item.id,
              type: "employee",
              title: `${item.firstName} ${item.lastName}`,
              subtitle: item.email,
              badge: String(item.status),
            });
          }
        })(),
      );
    }

    await Promise.all(tasks);
    return { query: q, results };
  }

  private async safeScope(
    actor: AuthenticatedUser,
    module: "students" | "leads" | "applications" | "tasks",
  ): Promise<Record<string, unknown> | null> {
    const scope = this.scope.resolveScope(actor, module, "view");
    if (scope === "none") return null;
    return this.scope.buildRecordWhere(actor, module, "view");
  }
}
