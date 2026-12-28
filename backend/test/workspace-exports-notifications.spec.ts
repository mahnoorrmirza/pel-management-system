import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { SystemOptionGroup } from "../src/generated/prisma/client";
import { AccessScopeService } from "../src/auth/access-scope.service";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import { ArchiveService } from "../src/archive/archive.service";
import { ExportsService } from "../src/exports/exports.service";
import { NotificationsService } from "../src/notifications/notifications.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { ReportsService } from "../src/reports/reports.service";
import { SettingsService } from "../src/settings/settings.service";
import { DocumentStorageService } from "../src/storage/document-storage.service";
import { WorkspaceService } from "../src/workspace/workspace.service";

const orgId = "5a941e88-9a02-430a-b257-84af84b5257f";
const adminId = "143ca303-67a4-4f4f-91e8-47d1e4d8793c";
const employeeId = "243ca303-67a4-4f4f-91e8-47d1e4d8793c";

const adminUser: AuthenticatedUser = {
  id: adminId,
  organizationId: orgId,
  email: "admin@example.test",
  firstName: "Admin",
  lastName: "User",
  phone: null,
  roles: [{ id: "r1", key: "administrator", name: "Administrator" }],
  permissions: [
    "reports.view.all",
    "students.view.all",
    "students.update.all",
    "settings.options.manage",
  ],
  sessionId: "s1",
};

const employeeUser: AuthenticatedUser = {
  id: employeeId,
  organizationId: orgId,
  email: "emp@example.test",
  firstName: "Staff",
  lastName: "Member",
  phone: null,
  roles: [{ id: "r2", key: "employee", name: "Employee" }],
  permissions: ["students.view.assigned"],
  sessionId: "s2",
};

test("notifications list and markRead are strictly scoped to organization and user", async () => {
  let seenWhere: Record<string, unknown> | undefined;
  const prisma = {
    notification: {
      findMany: async (args: { where: Record<string, unknown> }) => {
        seenWhere = args.where;
        return [];
      },
      count: async () => 2,
      findFirst: async () => null,
      updateMany: async (args: { where: Record<string, unknown> }) => {
        seenWhere = args.where;
        return { count: 2 };
      },
    },
  } as unknown as PrismaService;

  const service = new NotificationsService(prisma);
  const res = await service.list(employeeUser, { unreadOnly: true });
  assert.equal(res.unreadCount, 2);
  assert.deepEqual(seenWhere, {
    organizationId: orgId,
    userId: employeeId,
    isRead: false,
  });

  await assert.rejects(
    () => service.markRead(employeeUser, "99999999-9999-4999-8999-999999999999"),
    NotFoundException,
  );

  const marked = await service.markAllRead(employeeUser);
  assert.equal(marked.updated, 2);
  assert.equal(seenWhere?.userId, employeeId);
});

test("settings deleteOption blocks deletion when option is referenced by records", async () => {
  let deleted = false;
  const prisma = {
    systemOption: {
      findFirst: async () => ({
        id: "opt-1",
        organizationId: orgId,
        group: SystemOptionGroup.COUNTRIES,
        label: "Belgium",
        value: "Belgium",
        isBuiltIn: false,
      }),
      delete: async () => {
        deleted = true;
      },
    },
    student: { count: async () => 2 },
    lead: { count: async () => 1 },
    application: { count: async () => 0 },
    auditLog: { create: async () => ({}) },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(prisma),
  } as unknown as PrismaService;

  const service = new SettingsService(prisma);
  await assert.rejects(() => service.deleteOption(adminUser, "opt-1"), ConflictException);
  assert.equal(deleted, false);
});

test("settings deleteOption allows deletion when option has zero references", async () => {
  let deleted = false;
  const prisma = {
    systemOption: {
      findFirst: async () => ({
        id: "opt-2",
        organizationId: orgId,
        group: SystemOptionGroup.TASK_CATEGORIES,
        label: "Custom Cat",
        value: "Custom Cat",
        isBuiltIn: false,
      }),
      delete: async () => {
        deleted = true;
      },
    },
    task: { count: async () => 0 },
    auditLog: { create: async () => ({}) },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(prisma),
  } as unknown as PrismaService;

  const service = new SettingsService(prisma);
  const res = await service.deleteOption(adminUser, "opt-2");
  assert.deepEqual(res, { deleted: true, id: "opt-2" });
  assert.equal(deleted, true);
});

test("archive and restore update archivedAt, write audit log, and validate entityType", async () => {
  const auditActions: string[] = [];
  const prisma = {
    student: {
      findFirst: async () => ({ id: "stu-1" }),
      update: async (args: { data: { archivedAt: Date | null; archivedByUserId: string | null } }) => ({
        id: "stu-1",
        fullName: "Aisha Khan",
        archivedAt: args.data.archivedAt,
        archivedByUserId: args.data.archivedByUserId,
      }),
    },
    auditLog: {
      create: async (args: { data: { action: string } }) => {
        auditActions.push(args.data.action);
        return {};
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(prisma),
  } as unknown as PrismaService;

  const scope = new AccessScopeService(prisma);
  const storage = { delete: async () => {} } as unknown as DocumentStorageService;
  const service = new ArchiveService(prisma, scope, storage);

  await assert.rejects(
    () => service.archiveRecord(adminUser, "invalid-type", "stu-1"),
    BadRequestException,
  );

  const archived = await service.archiveRecord(adminUser, "student", "stu-1");
  assert.ok(archived.archivedAt instanceof Date);
  assert.equal(archived.archivedByUserId, adminId);

  const restored = await service.restoreRecord(adminUser, "student", "stu-1");
  assert.equal(restored.archivedAt, null);
  assert.equal(restored.archivedByUserId, null);

  assert.deepEqual(auditActions, ["students.archived", "students.restored"]);
});

test("workspace enforces ownership on saved filter deletion", async () => {
  const prisma = {
    savedFilter: {
      findFirst: async () => null,
    },
  } as unknown as PrismaService;
  const service = new WorkspaceService(prisma, new AccessScopeService(prisma));
  await assert.rejects(
    () => service.deleteSavedFilter(employeeUser, "filter-other"),
    NotFoundException,
  );
});

test("exports enforce permissions and produce real XLSX, formula-safe CSV, and PDF buffers", async () => {
  let auditCount = 0;
  const prisma = {
    student: {
      findMany: async () => [
        {
          reference: "STU-001",
          fullName: "=cmd|' /C calc'!A0",
          email: "student@example.test",
          phone: "+923001234567",
          city: "Lahore",
          intendedDestination: "Germany",
          intendedDegree: "Masters",
          status: "IN_PROGRESS",
          assignedEmployee: { firstName: "Admin", lastName: "User" },
          createdAt: new Date("2026-12-01T00:00:00.000Z"),
        },
      ],
    },
    auditLog: {
      create: async () => {
        auditCount += 1;
        return {};
      },
    },
  } as unknown as PrismaService;

  const scope = new AccessScopeService(prisma);
  const reportsService = new ReportsService(prisma, scope);
  const service = new ExportsService(prisma, scope, reportsService);

  await assert.rejects(
    () => service.generateExport(employeeUser, "students", "csv"),
    ForbiddenException,
  );

  const csvRes = await service.generateExport(adminUser, "students", "csv");
  const csvText = csvRes.buffer.toString("utf8");
  assert.ok(csvText.includes("'=cmd|' /C calc'!A0"));
  assert.equal(csvRes.contentType, "text/csv; charset=utf-8");

  const xlsxRes = await service.generateExport(adminUser, "students", "xlsx");
  assert.equal(xlsxRes.buffer.subarray(0, 2).toString("ascii"), "PK");

  const pdfRes = await service.generateExport(adminUser, "students", "pdf");
  assert.equal(pdfRes.buffer.subarray(0, 5).toString("ascii"), "%PDF-");

  assert.equal(auditCount, 3);
});
