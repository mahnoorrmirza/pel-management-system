import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import { Prisma, TaskStatus } from "../generated/prisma/client";
import { AccessScopeService } from "../auth/access-scope.service";
import { AuthenticatedUser } from "../auth/interfaces/authenticated-user.interface";
import { isMissingDocumentArchiveColumnError } from "../common/prisma-schema-compat";
import { PrismaService } from "../prisma/prisma.service";

function parseStrictIsoDate(raw: string, bound: "start" | "end", label: string): Date {
  const trimmed = raw.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    throw new BadRequestException(`${label} must be a valid YYYY-MM-DD date.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const suffix = bound === "start" ? "T00:00:00.000Z" : "T23:59:59.999Z";
  const date = new Date(`${trimmed}${suffix}`);
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() + 1 !== month ||
    date.getUTCDate() !== day
  ) {
    throw new BadRequestException(`${label} must be a valid calendar date.`);
  }
  return date;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: AccessScopeService,
  ) {}

  async getSummary(
    actor: AuthenticatedUser,
    dateFrom?: string,
    dateTo?: string,
  ) {
    const isAdmin = this.scope.isAdministrator(actor);
    const canAll = isAdmin || actor.permissions.includes("reports.view.all");
    const canTeam = actor.permissions.includes("reports.view.team");

    if (!canAll && !canTeam) {
      throw new ForbiddenException("You do not have permission to view reports.");
    }

    const teamIds = canAll ? null : await this.scope.getTeamUserIds(actor);
    const assignedFilter = teamIds ? { assignedEmployeeId: { in: teamIds } } : {};

    const createdAt: Prisma.DateTimeFilter = {};
    if (dateFrom?.trim()) {
      createdAt.gte = parseStrictIsoDate(dateFrom, "start", "dateFrom");
    }
    if (dateTo?.trim()) {
      createdAt.lte = parseStrictIsoDate(dateTo, "end", "dateTo");
    }
    if (createdAt.gte && createdAt.lte && createdAt.gte > createdAt.lte) {
      throw new BadRequestException("dateFrom must be on or before dateTo.");
    }
    const dateFilter = Object.keys(createdAt).length > 0 ? { createdAt } : {};

    const studentWhere: Prisma.StudentWhereInput = {
      organizationId: actor.organizationId,
      archivedAt: null,
      ...assignedFilter,
      ...dateFilter,
    };
    const leadWhere: Prisma.LeadWhereInput = {
      organizationId: actor.organizationId,
      archivedAt: null,
      ...assignedFilter,
      ...dateFilter,
    };
    const appWhere: Prisma.ApplicationWhereInput = {
      organizationId: actor.organizationId,
      archivedAt: null,
      ...assignedFilter,
      ...dateFilter,
    };
    const taskWhere: Prisma.TaskWhereInput = {
      organizationId: actor.organizationId,
      archivedAt: null,
      ...assignedFilter,
      ...dateFilter,
    };
    const docWhere: Prisma.DocumentWhereInput = {
      organizationId: actor.organizationId,
      archivedAt: null,
      student: {
        archivedAt: null,
        ...(teamIds ? { assignedEmployeeId: { in: teamIds } } : {}),
      },
      ...dateFilter,
    };

    const now = new Date();
    const startOfToday = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );

    const [
      totalStudents,
      studentsByStatus,
      totalLeads,
      convertedLeads,
      leadsByStatus,
      leadsBySource,
      totalApplications,
      appsByStatus,
      appsByCountry,
      appsByUniversity,
      appsByIntake,
      appsByVisa,
      docsByStatus,
      tasksByStatus,
      overdueTasks,
      employees,
      studentLoad,
      appLoad,
      taskLoad,
    ] = await Promise.all([
      this.prisma.student.count({ where: studentWhere }),
      this.prisma.student.groupBy({
        by: ["status"],
        where: studentWhere,
        _count: { _all: true },
      }),
      this.prisma.lead.count({ where: leadWhere }),
      this.prisma.lead.count({
        where: { ...leadWhere, convertedStudentId: { not: null } },
      }),
      this.prisma.lead.groupBy({
        by: ["status"],
        where: leadWhere,
        _count: { _all: true },
      }),
      this.prisma.lead.groupBy({
        by: ["source"],
        where: leadWhere,
        _count: { _all: true },
      }),
      this.prisma.application.count({ where: appWhere }),
      this.prisma.application.groupBy({
        by: ["status"],
        where: appWhere,
        _count: { _all: true },
      }),
      this.prisma.application.groupBy({
        by: ["country"],
        where: appWhere,
        _count: { _all: true },
        orderBy: { _count: { country: "desc" } },
        take: 10,
      }),
      this.prisma.application.groupBy({
        by: ["university"],
        where: appWhere,
        _count: { _all: true },
        orderBy: { _count: { university: "desc" } },
        take: 10,
      }),
      this.prisma.application.groupBy({
        by: ["intake"],
        where: appWhere,
        _count: { _all: true },
        orderBy: { _count: { intake: "desc" } },
        take: 10,
      }),
      this.prisma.application.groupBy({
        by: ["visaStatus"],
        where: appWhere,
        _count: { _all: true },
      }),
      this.groupDocumentsByStatusSafe(docWhere),
      this.prisma.task.groupBy({
        by: ["status"],
        where: taskWhere,
        _count: { _all: true },
      }),
      this.prisma.task.count({
        where: {
          ...taskWhere,
          status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS] },
          dueAt: { lt: startOfToday },
        },
      }),
      this.prisma.user.findMany({
        where: {
          organizationId: actor.organizationId,
          ...(teamIds ? { id: { in: teamIds } } : {}),
        },
        select: { id: true, firstName: true, lastName: true, jobTitle: true },
      }),
      this.prisma.student.groupBy({
        by: ["assignedEmployeeId"],
        where: { ...studentWhere, assignedEmployeeId: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.application.groupBy({
        by: ["assignedEmployeeId"],
        where: { ...appWhere, assignedEmployeeId: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.task.groupBy({
        by: ["assignedEmployeeId"],
        where: {
          ...taskWhere,
          assignedEmployeeId: { not: null },
          status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS] },
        },
        _count: { _all: true },
      }),
    ]);

    const studentMap = new Map(studentLoad.map((r) => [r.assignedEmployeeId, r._count._all]));
    const appMap = new Map(appLoad.map((r) => [r.assignedEmployeeId, r._count._all]));
    const taskMap = new Map(taskLoad.map((r) => [r.assignedEmployeeId, r._count._all]));

    const conversionRate =
      totalLeads > 0 ? Math.round((convertedLeads / totalLeads) * 1000) / 10 : 0;

    return {
      range: { dateFrom: dateFrom ?? null, dateTo: dateTo ?? null },
      overview: {
        totalStudents,
        totalLeads,
        convertedLeads,
        conversionRate,
        totalApplications,
        overdueTasks,
      },
      studentsByStatus: studentsByStatus.map((r) => ({
        label: r.status,
        count: r._count._all,
      })),
      leadsByStatus: leadsByStatus.map((r) => ({
        label: r.status,
        count: r._count._all,
      })),
      leadsBySource: leadsBySource.map((r) => ({
        label: r.source,
        count: r._count._all,
      })),
      applicationsByStatus: appsByStatus.map((r) => ({
        label: r.status,
        count: r._count._all,
      })),
      applicationsByCountry: appsByCountry.map((r) => ({
        label: r.country,
        count: r._count._all,
      })),
      applicationsByUniversity: appsByUniversity.map((r) => ({
        label: r.university,
        count: r._count._all,
      })),
      applicationsByIntake: appsByIntake.map((r) => ({
        label: r.intake,
        count: r._count._all,
      })),
      applicationsByVisaStatus: appsByVisa.map((r) => ({
        label: r.visaStatus,
        count: r._count._all,
      })),
      documentsByStatus: docsByStatus.map((r) => ({
        label: r.status,
        count: r._count._all,
      })),
      tasksByStatus: tasksByStatus.map((r) => ({
        label: r.status,
        count: r._count._all,
      })),
      employeeWorkload: employees.map((emp) => ({
        id: emp.id,
        name: `${emp.firstName} ${emp.lastName}`,
        jobTitle: emp.jobTitle,
        students: studentMap.get(emp.id) ?? 0,
        applications: appMap.get(emp.id) ?? 0,
        openTasks: taskMap.get(emp.id) ?? 0,
      })),
    };
  }

  private async groupDocumentsByStatusSafe(docWhere: Prisma.DocumentWhereInput) {
    try {
      return await this.prisma.document.groupBy({
        by: ["status"],
        where: docWhere,
        _count: { _all: true },
      });
    } catch (error) {
      if (!isMissingDocumentArchiveColumnError(error)) {
        throw error;
      }
      const { archivedAt: _omitArchivedAt, ...legacyWhere } = docWhere;
      void _omitArchivedAt;
      return this.prisma.document.groupBy({
        by: ["status"],
        where: legacyWhere,
        _count: { _all: true },
      });
    }
  }
}
