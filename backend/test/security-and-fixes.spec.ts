import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { BadRequestException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AccessScopeService } from "../src/auth/access-scope.service";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import { ActivityService } from "../src/activity/activity.service";
import { ApplicationsService } from "../src/applications/applications.service";
import { ReferenceSequenceService } from "../src/common/reference-sequence.service";
import { DocumentsService } from "../src/documents/documents.service";
import { CustomFieldType } from "../src/generated/prisma/client";
import { LeadsService } from "../src/leads/leads.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { ReportsService } from "../src/reports/reports.service";
import { SettingsService } from "../src/settings/settings.service";
import { DocumentStorageService } from "../src/storage/document-storage.service";
import { StudentsService } from "../src/students/students.service";
import { TasksService } from "../src/tasks/tasks.service";

const orgId = "5a941e88-9a02-430a-b257-84af84b5257f";
const managerId = "143ca303-67a4-4f4f-91e8-47d1e4d8793c";
const reportId = "ab89d8ce-66d5-4db4-b33c-50be0ddb225f";
const otherId = "98c3f161-47af-4f42-8a7b-8dd1f1246125";

function makeActor(roleKey: string, permissions: string[], id = managerId): AuthenticatedUser {
  return {
    id,
    organizationId: orgId,
    email: `${roleKey}@example.test`,
    firstName: roleKey,
    lastName: "User",
    phone: null,
    roles: [{ id: "role-id", key: roleKey, name: roleKey }],
    permissions,
    sessionId: "c26840bd-c296-4b19-8061-d5c64c995007",
  };
}

test("manager search keeps team scope inside AND for students, leads, and applications", async () => {
  let studentWhere: { AND?: Record<string, unknown>[] } = {};
  let leadWhere: { AND?: Record<string, unknown>[] } = {};
  let appWhere: { AND?: Record<string, unknown>[] } = {};

  const prisma = {
    user: {
      findMany: async () => [
        { id: managerId, managerId: null },
        { id: reportId, managerId },
      ],
    },
    student: {
      count: async ({ where }: { where: typeof studentWhere }) => {
        studentWhere = where;
        return 0;
      },
      findMany: async () => [],
    },
    lead: {
      count: async ({ where }: { where: typeof leadWhere }) => {
        leadWhere = where;
        return 0;
      },
      findMany: async () => [],
    },
    application: {
      count: async ({ where }: { where: typeof appWhere }) => {
        appWhere = where;
        return 0;
      },
      findMany: async () => [],
    },
    $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
  } as unknown as PrismaService;

  const scope = new AccessScopeService(prisma);
  const refs = new ReferenceSequenceService();
  const manager = makeActor("manager", [
    "students.view.team",
    "leads.view.team",
    "applications.view.team",
  ]);

  await new StudentsService(prisma, scope, refs).list(manager, {
    page: 1,
    pageSize: 20,
    search: "ali",
  } as never);
  await new LeadsService(prisma, scope, refs).list(manager, {
    page: 1,
    pageSize: 20,
    search: "ali",
  } as never);
  await new ApplicationsService(prisma, scope, refs).list(manager, {
    page: 1,
    pageSize: 20,
    search: "oxford",
  } as never);

  for (const captured of [studentWhere, leadWhere, appWhere]) {
    assert.ok(Array.isArray(captured.AND), "where must use AND array");
    const hasTeamScope = captured.AND.some(
      (clause) => Array.isArray(clause.OR) && JSON.stringify(clause.OR).includes(reportId),
    );
    const hasSearch = captured.AND.some(
      (clause) => Array.isArray(clause.OR) && JSON.stringify(clause.OR).includes("contains"),
    );
    assert.ok(hasTeamScope, "team scope OR must be preserved inside AND");
    assert.ok(hasSearch, "search OR must be separate element inside AND");
  }
});

test("updateCustomField validates existing fieldType and options for SELECT/MULTI_SELECT", async () => {
  const prisma = {
    customFieldDefinition: {
      findFirst: async () => ({
        id: otherId,
        organizationId: orgId,
        entityType: "STUDENT",
        key: "visa_type",
        label: "Visa Type",
        fieldType: CustomFieldType.SELECT,
        options: ["Tier 4", "Short-term"],
        required: false,
        sortOrder: 0,
        isActive: true,
      }),
      update: async ({ data }: { data: Record<string, unknown> }) => ({
        id: otherId,
        ...data,
      }),
    },
    auditLog: { create: async () => ({}) },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma),
  } as unknown as PrismaService;

  const settings = new SettingsService(prisma);
  const admin = makeActor("admin", ["settings.fields.manage"]);

  await assert.rejects(
    () => settings.updateCustomField(admin, otherId, { options: [] }),
    BadRequestException,
  );

  const updated = await settings.updateCustomField(admin, otherId, {
    label: "Updated Visa Type",
  });
  assert.equal((updated as { label: string }).label, "Updated Visa Type");
});

test("leads.update cancels linked follow-up task when followUpDate is cleared", async () => {
  let updatedTaskData: Record<string, unknown> | undefined;
  let cancelledHistoryData: Record<string, unknown> | undefined;
  let updatedLeadData: Record<string, unknown> | undefined;
  const prisma = {
    lead: {
      findFirst: async () => ({
        id: otherId,
        organizationId: orgId,
        reference: "ENQ-2026-0001",
        followUpTaskId: reportId,
        assignedEmployeeId: managerId,
        createdByUserId: managerId,
        status: "Contacted",
        followUpDate: new Date("2026-12-30T12:00:00.000Z"),
        convertedStudentId: null,
      }),
      findFirstOrThrow: async () => ({
        id: otherId,
        reference: "ENQ-2026-0001",
        followUpTaskId: null,
        contactHistory: [],
      }),
      update: async ({ data }: { data: Record<string, unknown> }) => {
        updatedLeadData = data;
        return { id: otherId, ...data, contactHistory: [] };
      },
    },
    task: {
      findFirst: async () => ({
        id: reportId,
        status: "PENDING",
      }),
      update: async ({ data }: { data: Record<string, unknown> }) => {
        updatedTaskData = data;
        return {};
      },
    },
    taskStatusHistory: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        cancelledHistoryData = data;
        return {};
      },
    },
    auditLog: { create: async () => ({}) },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma),
  } as unknown as PrismaService;

  await new LeadsService(
    prisma,
    new AccessScopeService(prisma),
    new ReferenceSequenceService(),
  ).update(makeActor("admin", ["leads.manage", "leads.view.all"]), otherId, {
    followUpDate: null,
  } as never);

  assert.equal(updatedTaskData?.status, "CANCELLED");
  assert.equal(cancelledHistoryData?.status, "CANCELLED");
  assert.equal(updatedLeadData?.followUpTaskId, null);
});

test("reports reject malformed dates, impossible calendar dates, and reversed ranges", async () => {
  const prisma = {} as unknown as PrismaService;
  const reports = new ReportsService(prisma, new AccessScopeService(prisma));
  const admin = makeActor("admin", ["reports.view.all"]);

  await assert.rejects(
    () => reports.getSummary(admin, "not-a-date", undefined),
    BadRequestException,
  );
  await assert.rejects(
    () => reports.getSummary(admin, "2026-02-30", undefined),
    BadRequestException,
  );
  await assert.rejects(
    () => reports.getSummary(admin, "2026-12-31", "2026-01-01"),
    BadRequestException,
  );
});

test("tasks reject out-of-scope linked records and follow-ups include team report authors", async () => {
  let followUpWhere: Record<string, unknown> | undefined;
  const prisma = {
    user: {
      findFirst: async () => ({ id: managerId }),
      findMany: async () => [
        { id: managerId, managerId: null },
        { id: reportId, managerId },
      ],
    },
    student: {
      findFirst: async () => null,
    },
    followUp: {
      count: async ({ where }: { where: Record<string, unknown> }) => {
        followUpWhere = where;
        return 0;
      },
      findMany: async () => [],
    },
    $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
  } as unknown as PrismaService;

  const service = new TasksService(prisma, new AccessScopeService(prisma));
  const manager = makeActor("manager", [
    "tasks.manage",
    "tasks.view.team",
    "students.view.team",
  ]);

  await assert.rejects(
    () =>
      service.create(manager, {
        title: "Call student",
        category: "General",
        dueAt: "2026-12-31",
        studentId: otherId,
      } as never),
    BadRequestException,
  );

  await service.listFollowUps(manager, { page: 1, pageSize: 20 } as never);
  const serialized = JSON.stringify(followUpWhere);
  assert.ok(serialized.includes(reportId), "follow-up scope must include reporting team IDs");
  assert.ok(serialized.includes("authorUserId"), "follow-up scope must filter by authorUserId");
});

test("activity scoping checks both actor ownership and accessible entity IDs", async () => {
  let capturedWhere: Record<string, unknown> | undefined;
  const prisma = {
    student: { findMany: async () => [{ id: reportId }] },
    lead: { findMany: async () => [] },
    application: { findMany: async () => [] },
    task: { findMany: async () => [] },
    document: { findMany: async () => [] },
    auditLog: {
      count: async ({ where }: { where: Record<string, unknown> }) => {
        capturedWhere = where;
        return 0;
      },
      findMany: async () => [],
    },
    $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
  } as unknown as PrismaService;

  const activity = new ActivityService(prisma, new AccessScopeService(prisma));
  const employee = makeActor("employee", [
    "activity.view.self",
    "students.view.assigned",
  ]);

  await activity.list(employee, { page: 1, pageSize: 20 } as never);
  const serialized = JSON.stringify(capturedWhere);
  assert.ok(serialized.includes(`"actorUserId":"${managerId}"`));
  assert.ok(serialized.includes(reportId));
});

test("document storage enforces magic-byte validation and blocks spoofed executables", async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "pel-storage-test-"));
  try {
    const config = {
      get: (key: string) => (key === "UPLOAD_DIR" ? tempRoot : undefined),
    } as unknown as ConfigService;
    const storage = new DocumentStorageService(config);

    // Valid PDF magic bytes should succeed
    const pdfBuf = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n");
    const saved = await storage.save(orgId, {
      originalname: "transcript.pdf",
      mimetype: "application/pdf",
      buffer: pdfBuf,
      size: pdfBuf.length,
    });
    assert.ok(saved.storageKey.endsWith(".pdf"));

    // Spoofed PDF containing Windows MZ executable header must be rejected
    const mzBuf = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
    await assert.rejects(
      () =>
        storage.save(orgId, {
          originalname: "fake.pdf",
          mimetype: "application/pdf",
          buffer: mzBuf,
          size: mzBuf.length,
        }),
      BadRequestException,
    );

    // Spoofed PNG containing ELF header must be rejected
    const elfBuf = Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01]);
    await assert.rejects(
      () =>
        storage.save(orgId, {
          originalname: "evil.png",
          mimetype: "image/png",
          buffer: elfBuf,
          size: elfBuf.length,
        }),
      BadRequestException,
    );

    // Plain text containing shebang script must be rejected
    const shBuf = Buffer.from("#!/bin/sh\necho hi\n");
    await assert.rejects(
      () =>
        storage.save(orgId, {
          originalname: "notes.txt",
          mimetype: "text/plain",
          buffer: shBuf,
          size: shBuf.length,
        }),
      BadRequestException,
    );
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("document remove soft-deletes into Trash, preserves stored file, and checks student update scope", async () => {
  let studentWhereUsed: unknown;
  let updatedData: Record<string, unknown> | undefined;
  let storageDeleteCalled = false;
  let auditAction: string | undefined;
  const prisma = {
    document: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        studentWhereUsed = where;
        return {
          id: otherId,
          organizationId: orgId,
          storageKey: "org/student/doc.pdf",
          originalName: "doc.pdf",
        };
      },
      update: async ({ data }: { data: Record<string, unknown> }) => {
        updatedData = data;
        return {};
      },
    },
    auditLog: {
      create: async ({ data }: { data: { action: string } }) => {
        auditAction = data.action;
        return {};
      },
    },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma),
  } as unknown as PrismaService;

  const storage = {
    delete: async () => {
      storageDeleteCalled = true;
    },
  } as unknown as DocumentStorageService;

  const employee = makeActor("employee", [
    "documents.delete",
    "students.update.assigned",
  ]);
  const result = await new DocumentsService(
    prisma,
    new AccessScopeService(prisma),
    storage,
  ).remove(employee, otherId);

  assert.deepEqual(result, { deleted: true, archived: true, id: otherId });
  assert.ok(updatedData?.archivedAt instanceof Date);
  assert.equal(updatedData?.archivedByUserId, managerId);
  assert.equal(auditAction, "documents.archived");
  assert.equal(storageDeleteCalled, false, "soft-delete must preserve stored file for Trash restore");
  assert.ok(
    JSON.stringify(studentWhereUsed).includes(`"assignedEmployeeId":"${managerId}"`),
    "remove() must enforce students update scope",
  );
});
