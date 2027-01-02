import assert from "node:assert/strict";
import test from "node:test";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { AccessScopeService } from "../src/auth/access-scope.service";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import {
  SYSTEM_ROLE_DEFINITIONS,
  SYSTEM_ROLE_KEYS,
} from "../src/auth/rbac-catalog";
import { ArchiveController } from "../src/archive/archive.controller";
import { ArchiveService } from "../src/archive/archive.service";
import { DocumentsService } from "../src/documents/documents.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { DocumentStorageService } from "../src/storage/document-storage.service";

const orgId = "11111111-1111-4111-8111-111111111111";

const adminActor: AuthenticatedUser = {
  id: "22222222-2222-4222-8222-222222222222",
  organizationId: orgId,
  email: "admin@pel.test",
  firstName: "Admin",
  lastName: "User",
  phone: null,
  roles: [{ id: "role-admin", key: SYSTEM_ROLE_KEYS.ADMIN, name: "Administrator" }],
  permissions: SYSTEM_ROLE_DEFINITIONS.find((r) => r.key === SYSTEM_ROLE_KEYS.ADMIN)!
    .permissionKeys.slice(),
  sessionId: "33333333-3333-4333-8333-333333333333",
};

const managerActor: AuthenticatedUser = {
  id: "44444444-4444-4444-8444-444444444444",
  organizationId: orgId,
  email: "manager@pel.test",
  firstName: "Manager",
  lastName: "User",
  phone: null,
  roles: [{ id: "role-manager", key: SYSTEM_ROLE_KEYS.MANAGER, name: "Manager" }],
  permissions: SYSTEM_ROLE_DEFINITIONS.find((r) => r.key === SYSTEM_ROLE_KEYS.MANAGER)!
    .permissionKeys.slice(),
  sessionId: "55555555-5555-4555-8555-555555555555",
};

const employeeActor: AuthenticatedUser = {
  id: "66666666-6666-4666-8666-666666666666",
  organizationId: orgId,
  email: "employee@pel.test",
  firstName: "Employee",
  lastName: "User",
  phone: null,
  roles: [{ id: "role-employee", key: SYSTEM_ROLE_KEYS.EMPLOYEE, name: "Employee" }],
  permissions: SYSTEM_ROLE_DEFINITIONS.find((r) => r.key === SYSTEM_ROLE_KEYS.EMPLOYEE)!
    .permissionKeys.slice(),
  sessionId: "77777777-7777-4777-8777-777777777777",
};

test("DocumentsService.remove soft-deletes document into Trash without unlinking stored file", async () => {
  const updatedPayloads: Record<string, unknown>[] = [];
  const auditActions: string[] = [];
  const unlinkedKeys: string[] = [];
  const findWheres: Record<string, unknown>[] = [];

  const prisma = {
    document: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        findWheres.push(where);
        return { id: "doc-1", studentId: "stu-1", originalName: "passport.pdf" };
      },
      update: async ({ data }: { data: Record<string, unknown> }) => {
        updatedPayloads.push(data);
        return { id: "doc-1" };
      },
    },
    auditLog: {
      create: async ({ data }: { data: { action: string } }) => {
        auditActions.push(data.action);
        return {};
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(prisma),
  } as unknown as PrismaService;

  const storage = {
    delete: async (key: string) => {
      unlinkedKeys.push(key);
    },
  } as unknown as DocumentStorageService;

  const service = new DocumentsService(
    prisma,
    new AccessScopeService(prisma),
    storage,
  );

  const res = await service.remove(adminActor, "doc-1");
  assert.deepEqual(res, { deleted: true, archived: true, id: "doc-1" });
  assert.equal(unlinkedKeys.length, 0, "soft delete must preserve physical file until permanent delete");
  assert.equal(updatedPayloads.length, 1);
  assert.ok(updatedPayloads[0].archivedAt instanceof Date);
  assert.equal(updatedPayloads[0].archivedByUserId, adminActor.id);
  assert.equal(findWheres[0].archivedAt, null);
  assert.equal((findWheres[0].student as { archivedAt: unknown }).archivedAt, null);
  assert.deepEqual(auditActions, ["documents.archived"]);
});

test("Trash listing returns all 5 entity types, resolves deletedBy names, and keeps Manager search inside team scope", async () => {
  const capturedStudentWheres: Record<string, unknown>[] = [];
  const queriedModels: string[] = [];

  const prisma = {
    user: {
      findMany: async ({ where }: { where: Record<string, unknown> }) => {
        if ("id" in where) {
          return [{ id: adminActor.id, firstName: "Admin", lastName: "Owner", email: adminActor.email }];
        }
        return [
          { id: managerActor.id, managerId: null },
          { id: employeeActor.id, managerId: managerActor.id },
        ];
      },
    },
    student: {
      count: async () => 1,
      findMany: async ({ where }: { where: Record<string, unknown> }) => {
        queriedModels.push("student");
        capturedStudentWheres.push(where);
        return [
          {
            id: "stu-1",
            reference: "PEL-2026-0001",
            fullName: "Aisha Khan",
            intendedDestination: "UK",
            archivedAt: new Date("2026-12-27T10:00:00.000Z"),
            archivedByUserId: adminActor.id,
          },
        ];
      },
    },
    lead: {
      count: async () => 0,
      findMany: async () => {
        queriedModels.push("lead");
        return [];
      },
    },
    application: {
      count: async () => 1,
      findMany: async () => {
        queriedModels.push("application");
        return [
          {
            id: "app-1",
            reference: "APP-001",
            university: "TU Munich",
            program: "MSc CS",
            archivedAt: new Date("2026-12-27T11:00:00.000Z"),
            archivedByUserId: adminActor.id,
            student: { fullName: "Aisha Khan", archivedAt: new Date("2026-12-27T10:00:00.000Z") },
          },
        ];
      },
    },
    task: {
      count: async () => 0,
      findMany: async () => {
        queriedModels.push("task");
        return [];
      },
    },
    document: {
      count: async () => 1,
      findMany: async () => {
        queriedModels.push("document");
        return [
          {
            id: "doc-1",
            originalName: "transcript.pdf",
            category: "Transcript",
            archivedAt: new Date("2026-12-27T12:00:00.000Z"),
            archivedByUserId: null,
            student: {
              fullName: "Aisha Khan",
              reference: "PEL-2026-0001",
              archivedAt: new Date("2026-12-27T10:00:00.000Z"),
            },
          },
        ];
      },
    },
  } as unknown as PrismaService;

  const storage = { delete: async () => {} } as unknown as DocumentStorageService;
  const service = new ArchiveService(prisma, new AccessScopeService(prisma), storage);

  // Manager search MUST keep team OR clause inside AND (never overwritten by search OR)
  const managerRes = await service.listArchived(managerActor, { search: "Aisha" });
  assert.equal(managerRes.meta.total, 3);
  assert.equal(managerRes.data[0].entityType, "document");
  assert.equal(managerRes.data[0].archivedByName, "System");
  assert.equal(managerRes.data[0].parentArchived, true);
  assert.equal(managerRes.data[1].entityType, "application");
  assert.equal(managerRes.data[1].parentArchived, true);
  assert.equal(managerRes.data[2].archivedByName, "Admin Owner");

  const stuAnd = capturedStudentWheres[0].AND as Record<string, unknown>[];
  assert.ok(Array.isArray(stuAnd), "Trash query must wrap scope and search inside AND");
  assert.equal(stuAnd.length, 2);
  assert.ok("OR" in stuAnd[0], "Team scope OR clause must be preserved");
  assert.ok("OR" in stuAnd[1], "Search OR clause must be separate inside AND");

  // Employee must NOT be able to view trashed enquiries directly
  queriedModels.length = 0;
  await service.listArchived(employeeActor, {});
  assert.equal(queriedModels.includes("lead"), false);
  await assert.rejects(
    () => service.listArchived(employeeActor, { entityType: "lead" }),
    ForbiddenException,
  );
});

test("permanentlyDeleteRecord enforces Admin-only access, dependency checks, cleanup, and file removal warning", async () => {
  const deletedModels: string[] = [];
  const auditActions: string[] = [];
  const unlinkedKeys: string[] = [];
  let studentAppCount = 1;
  let shouldFailUnlink = true;

  const prisma = {
    student: {
      findFirst: async () => ({ id: "stu-1", reference: "PEL-2026-0001", fullName: "Blocked Student" }),
      delete: async () => {
        deletedModels.push("student");
      },
    },
    application: { count: async () => studentAppCount },
    document: {
      count: async () => 0,
      findFirst: async () => ({ id: "doc-1", originalName: "passport.pdf", storageKey: "org/doc-1.pdf" }),
      delete: async () => {
        deletedModels.push("document");
      },
    },
    task: { count: async () => 0 },
    followUp: {
      count: async () => 0,
      updateMany: async () => ({ count: 0 }),
      deleteMany: async () => ({ count: 0 }),
    },
    lead: {
      count: async () => 0,
      updateMany: async () => ({ count: 0 }),
    },
    userFavorite: {
      deleteMany: async () => {
        deletedModels.push("userFavorite");
      },
    },
    recentRecordView: {
      deleteMany: async () => {
        deletedModels.push("recentRecordView");
      },
    },
    auditLog: {
      create: async ({ data }: { data: { action: string } }) => {
        auditActions.push(data.action);
        return {};
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(prisma),
  } as unknown as PrismaService;

  const storage = {
    delete: async (key: string) => {
      unlinkedKeys.push(key);
      if (shouldFailUnlink) {
        throw new Error("Disk busy");
      }
    },
  } as unknown as DocumentStorageService;

  const service = new ArchiveService(prisma, new AccessScopeService(prisma), storage);

  await assert.rejects(
    () => service.permanentlyDeleteRecord(managerActor, "document", "doc-1"),
    ForbiddenException,
  );
  await assert.rejects(
    () => service.permanentlyDeleteRecord(employeeActor, "student", "stu-1"),
    ForbiddenException,
  );

  // Blocked when linked application exists (no cascade delete)
  await assert.rejects(
    () => service.permanentlyDeleteRecord(adminActor, "student", "stu-1"),
    ConflictException,
  );
  assert.equal(deletedModels.includes("student"), false);

  // Unlinked student deletes cleanly with favorite/recent cleanup
  studentAppCount = 0;
  const stuRes = await service.permanentlyDeleteRecord(adminActor, "student", "stu-1");
  assert.deepEqual(stuRes, { deleted: true, entityType: "student", id: "stu-1" });
  assert.equal(deletedModels.includes("student"), true);
  assert.equal(deletedModels.includes("userFavorite"), true);
  assert.equal(deletedModels.includes("recentRecordView"), true);

  // Document permanent delete surfaces fileCleanupWarning if unlink fails
  const docRes = await service.permanentlyDeleteRecord(adminActor, "document", "doc-1");
  assert.deepEqual(docRes, {
    deleted: true,
    entityType: "document",
    id: "doc-1",
    fileCleanupWarning: true,
  });
  assert.deepEqual(unlinkedKeys, ["org/doc-1.pdf"]);
  assert.deepEqual(auditActions, [
    "students.permanently_deleted",
    "documents.permanently_deleted",
  ]);

  shouldFailUnlink = false;
});

test("emptyTrash requires Admin + EMPTY_TRASH confirmation, runs bottom-up, skips blocked items, and logs audit event", async () => {
  const order: string[] = [];
  const auditActions: string[] = [];
  const unlinkedKeys: string[] = [];

  const prisma = {
    document: {
      findMany: async () => {
        order.push("list:document");
        return [{ id: "doc-1" }];
      },
      findFirst: async () => ({ id: "doc-1", originalName: "cv.pdf", storageKey: "org/cv.pdf" }),
      count: async () => 0,
      delete: async () => {
        order.push("delete:document");
      },
    },
    task: {
      findMany: async () => {
        order.push("list:task");
        return [];
      },
      count: async () => 0,
    },
    application: {
      findMany: async () => {
        order.push("list:application");
        return [];
      },
      count: async () => 0,
    },
    lead: {
      findMany: async () => {
        order.push("list:lead");
        return [{ id: "lead-blocked" }];
      },
      findFirst: async () => ({ id: "lead-blocked", reference: "ENQ-009", fullName: "Linked Lead" }),
      count: async () => 0,
    },
    student: {
      findMany: async () => {
        order.push("list:student");
        return [];
      },
    },
    followUp: {
      count: async ({ where }: { where: { leadId?: string } }) => (where.leadId ? 2 : 0),
    },
    userFavorite: { deleteMany: async () => ({}) },
    recentRecordView: { deleteMany: async () => ({}) },
    auditLog: {
      create: async ({ data }: { data: { action: string } }) => {
        auditActions.push(data.action);
        return {};
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(prisma),
  } as unknown as PrismaService;

  const storage = {
    delete: async (key: string) => {
      unlinkedKeys.push(key);
    },
  } as unknown as DocumentStorageService;

  const service = new ArchiveService(prisma, new AccessScopeService(prisma), storage);

  await assert.rejects(
    () => service.emptyTrash(managerActor, { confirm: "EMPTY_TRASH" }),
    ForbiddenException,
  );
  await assert.rejects(
    () => service.emptyTrash(adminActor, { confirm: "WRONG" }),
    BadRequestException,
  );

  const res = await service.emptyTrash(adminActor, { confirm: "EMPTY_TRASH" });
  assert.equal(res.deletedCount, 1);
  assert.equal(res.skippedCount, 1);
  assert.equal(res.deletedByType.document, 1);
  assert.equal(res.skippedByType.lead, 1);
  assert.equal(res.fileCleanupWarnings, 0);
  assert.deepEqual(unlinkedKeys, ["org/cv.pdf"]);
  assert.deepEqual(order, [
    "list:document",
    "delete:document",
    "list:task",
    "list:application",
    "list:lead",
    "list:student",
  ]);
  assert.deepEqual(auditActions, ["documents.permanently_deleted", "trash.emptied"]);
});

test("restoreRecord rejects active records and warns when parent student is still in Trash", async () => {
  let docFound: { id: string; student: { archivedAt: Date | null } } | null = null;
  const prisma = {
    document: {
      findFirst: async () => docFound,
      update: async () => ({
        id: "doc-1",
        originalName: "passport.pdf",
        archivedAt: null,
        archivedByUserId: null,
      }),
    },
    auditLog: { create: async () => ({}) },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(prisma),
  } as unknown as PrismaService;

  const storage = { delete: async () => {} } as unknown as DocumentStorageService;
  const service = new ArchiveService(prisma, new AccessScopeService(prisma), storage);

  await assert.rejects(
    () => service.restoreRecord(adminActor, "document", "doc-active"),
    NotFoundException,
  );

  docFound = { id: "doc-1", student: { archivedAt: new Date("2026-12-20T00:00:00.000Z") } };
  const restored = await service.restoreRecord(adminActor, "document", "doc-1");
  assert.equal(restored.archivedAt, null);
  assert.equal("parentArchived" in restored && restored.parentArchived, true);

  // Employee without documents.delete cannot restore a document
  const empNoDocDelete: AuthenticatedUser = {
    ...employeeActor,
    permissions: employeeActor.permissions.filter((p) => p !== "documents.delete"),
  };
  await assert.rejects(
    () => service.restoreRecord(empNoDocDelete, "document", "doc-1"),
    ForbiddenException,
  );
});

test("permanent delete resolves circular dependency across student, application, and task without leaving orphans", async () => {
  const archivedAt = new Date("2026-12-27T09:00:00.000Z");

  const state = {
    students: [
      { id: "stu-trash", organizationId: orgId, reference: "PEL-2026-0101", fullName: "Trash Student", archivedAt },
      { id: "stu-other", organizationId: orgId, reference: "PEL-2026-0102", fullName: "Unrelated Student", archivedAt: null as Date | null },
    ],
    applications: [
      { id: "app-trash", organizationId: orgId, reference: "APP-101", university: "Uni A", program: "MSc", studentId: "stu-trash", archivedAt },
      { id: "app-other", organizationId: orgId, reference: "APP-102", university: "Uni B", program: "BSc", studentId: "stu-other", archivedAt: null as Date | null },
    ],
    documents: [
      { id: "doc-opt-link", organizationId: orgId, originalName: "cv.pdf", studentId: "stu-trash", applicationId: "app-trash", storageKey: "k1", archivedAt },
      { id: "doc-other", organizationId: orgId, originalName: "id.pdf", studentId: "stu-other", applicationId: "app-other", storageKey: "k2", archivedAt: null as Date | null },
    ],
    tasks: [
      { id: "task-trash", organizationId: orgId, title: "Chase offer", category: "Application", status: "Pending", studentId: "stu-trash", applicationId: "app-trash", leadId: null as string | null, archivedAt },
      { id: "task-app-only-active", organizationId: orgId, title: "Upload LOR", category: "Application", status: "Pending", studentId: null as string | null, applicationId: "app-trash", leadId: null as string | null, archivedAt: null as Date | null },
      { id: "task-other", organizationId: orgId, title: "Other task", category: "General", status: "Pending", studentId: "stu-other", applicationId: "app-other", leadId: null as string | null, archivedAt: null as Date | null },
    ],
    leads: [
      { id: "lead-converted", organizationId: orgId, reference: "ENQ-101", fullName: "Trash Student", convertedStudentId: "stu-trash" as string | null, archivedAt: archivedAt as Date | null },
      { id: "lead-other", organizationId: orgId, reference: "ENQ-102", fullName: "Other Lead", convertedStudentId: "stu-other" as string | null, archivedAt: null as Date | null },
    ],
    followUps: [
      { id: "fu-task-only", organizationId: orgId, studentId: null as string | null, taskId: "task-trash" as string | null, leadId: null as string | null },
      { id: "fu-shared-task-student", organizationId: orgId, studentId: "stu-trash" as string | null, taskId: "task-trash" as string | null, leadId: null as string | null },
      { id: "fu-student-only", organizationId: orgId, studentId: "stu-trash" as string | null, taskId: null as string | null, leadId: null as string | null },
      { id: "fu-shared-student-lead", organizationId: orgId, studentId: "stu-trash" as string | null, taskId: null as string | null, leadId: "lead-converted" as string | null },
      { id: "fu-other", organizationId: orgId, studentId: "stu-other" as string | null, taskId: "task-other" as string | null, leadId: null as string | null },
    ],
  };

  const auditLogs: Array<{ action: string; entityType: string; entityId: string; metadata: Record<string, unknown> }> = [];

  const matchesNullableDate = (value: Date | null, cond: unknown) => {
    if (cond === undefined) return true;
    if (cond === null) return value === null;
    if (typeof cond === "object" && cond !== null && "not" in cond && (cond as { not: unknown }).not === null) {
      return value !== null;
    }
    return value === cond;
  };

  const matchesFollowUp = (row: typeof state.followUps[number], where: Record<string, unknown>): boolean => {
    if (where.organizationId && row.organizationId !== where.organizationId) return false;
    for (const key of ["studentId", "taskId", "leadId"] as const) {
      if (!(key in where)) continue;
      const cond = where[key];
      if (cond === null && row[key] !== null) return false;
      if (typeof cond === "string" && row[key] !== cond) return false;
      if (typeof cond === "object" && cond !== null && "not" in cond && (cond as { not: unknown }).not === null) {
        if (row[key] === null) return false;
      }
    }
    if (Array.isArray(where.OR)) {
      return (where.OR as Record<string, unknown>[]).some((clause) => matchesFollowUp(row, clause));
    }
    return true;
  };

  const prisma = {
    user: { findMany: async () => [] },
    student: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) =>
        state.students.find(
          (s) =>
            s.id === where.id &&
            s.organizationId === where.organizationId &&
            matchesNullableDate(s.archivedAt, where.archivedAt),
        ) ?? null,
      delete: async ({ where }: { where: { id_organizationId: { id: string } } }) => {
        state.students = state.students.filter((s) => s.id !== where.id_organizationId.id);
      },
    },
    application: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) =>
        state.applications.find(
          (a) =>
            a.id === where.id &&
            a.organizationId === where.organizationId &&
            matchesNullableDate(a.archivedAt, where.archivedAt),
        ) ?? null,
      count: async ({ where }: { where: Record<string, unknown> }) =>
        state.applications.filter(
          (a) =>
            a.organizationId === where.organizationId &&
            a.studentId === where.studentId &&
            matchesNullableDate(a.archivedAt, where.archivedAt),
        ).length,
      delete: async ({ where }: { where: { id_organizationId: { id: string } } }) => {
        state.applications = state.applications.filter((a) => a.id !== where.id_organizationId.id);
      },
    },
    document: {
      count: async ({ where }: { where: Record<string, unknown> }) =>
        state.documents.filter(
          (d) =>
            d.organizationId === where.organizationId &&
            d.studentId === where.studentId &&
            matchesNullableDate(d.archivedAt, where.archivedAt),
        ).length,
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        let count = 0;
        for (const d of state.documents) {
          if (d.organizationId === where.organizationId && d.applicationId === where.applicationId) {
            if ("applicationId" in data) d.applicationId = data.applicationId as string;
            count += 1;
          }
        }
        return { count };
      },
      findFirst: async ({ where }: { where: Record<string, unknown> }) =>
        state.documents.find(
          (d) =>
            d.id === where.id &&
            d.organizationId === where.organizationId &&
            matchesNullableDate(d.archivedAt, where.archivedAt),
        ) ?? null,
      delete: async ({ where }: { where: { id_organizationId: { id: string } } }) => {
        state.documents = state.documents.filter((d) => d.id !== where.id_organizationId.id);
      },
    },
    task: {
      count: async ({ where }: { where: Record<string, unknown> }) =>
        state.tasks.filter(
          (t) =>
            t.organizationId === where.organizationId &&
            t.studentId === where.studentId &&
            matchesNullableDate(t.archivedAt, where.archivedAt),
        ).length,
      findFirst: async ({ where }: { where: Record<string, unknown> }) =>
        state.tasks.find(
          (t) =>
            t.id === where.id &&
            t.organizationId === where.organizationId &&
            matchesNullableDate(t.archivedAt, where.archivedAt),
        ) ?? null,
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        let count = 0;
        for (const t of state.tasks) {
          if (t.organizationId !== where.organizationId) continue;
          if ("applicationId" in where && t.applicationId !== where.applicationId) continue;
          if ("archivedAt" in where && !matchesNullableDate(t.archivedAt, where.archivedAt)) continue;
          if ("studentId" in where && t.studentId !== where.studentId) continue;
          if ("leadId" in where && t.leadId !== where.leadId) continue;
          if ("studentId" in data) t.studentId = data.studentId as string | null;
          if ("applicationId" in data) t.applicationId = data.applicationId as string | null;
          count += 1;
        }
        return { count };
      },
      delete: async ({ where }: { where: { id_organizationId: { id: string } } }) => {
        state.tasks = state.tasks.filter((t) => t.id !== where.id_organizationId.id);
      },
    },
    lead: {
      count: async ({ where }: { where: Record<string, unknown> }) =>
        state.leads.filter(
          (l) =>
            l.organizationId === where.organizationId &&
            l.convertedStudentId === where.convertedStudentId &&
            matchesNullableDate(l.archivedAt, where.archivedAt),
        ).length,
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        let count = 0;
        for (const l of state.leads) {
          if (
            l.organizationId === where.organizationId &&
            l.convertedStudentId === where.convertedStudentId &&
            matchesNullableDate(l.archivedAt, where.archivedAt)
          ) {
            l.convertedStudentId = data.convertedStudentId as string | null;
            count += 1;
          }
        }
        return { count };
      },
    },
    followUp: {
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        let count = 0;
        for (const fu of state.followUps) {
          if (matchesFollowUp(fu, where)) {
            if ("studentId" in data) fu.studentId = data.studentId as string | null;
            if ("taskId" in data) fu.taskId = data.taskId as string | null;
            count += 1;
          }
        }
        return { count };
      },
      deleteMany: async ({ where }: { where: Record<string, unknown> }) => {
        const before = state.followUps.length;
        state.followUps = state.followUps.filter((fu) => !matchesFollowUp(fu, where));
        return { count: before - state.followUps.length };
      },
    },
    userFavorite: { deleteMany: async () => ({ count: 0 }) },
    recentRecordView: { deleteMany: async () => ({ count: 0 }) },
    auditLog: {
      create: async ({ data }: { data: { action: string; entityType: string; entityId: string; metadata: Record<string, unknown> } }) => {
        auditLogs.push(data);
        return {};
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(prisma),
  } as unknown as PrismaService;

  const storage = { delete: async () => {} } as unknown as DocumentStorageService;
  const service = new ArchiveService(prisma, new AccessScopeService(prisma), storage);

  // 1. Deleting student while children exist fails with actionable active-vs-trashed message
  await assert.rejects(
    () => service.permanentlyDeleteRecord(adminActor, "student", "stu-trash"),
    (err: unknown) =>
      err instanceof ConflictException &&
      err.message.includes("1 application(s) in Trash") &&
      err.message.includes("1 document(s) in Trash") &&
      err.message.includes("1 task(s) in Trash"),
  );

  // 2. Permanently delete application independently while parent student is still in Trash
  const appDel = await service.permanentlyDeleteRecord(adminActor, "application", "app-trash");
  assert.deepEqual(appDel, { deleted: true, entityType: "application", id: "app-trash" });
  assert.equal(state.applications.some((a) => a.id === "app-trash"), false);
  assert.equal(state.students.some((s) => s.id === "stu-trash"), true, "parent student must remain until explicitly deleted");
  // Optional document link detached without deleting the document
  assert.equal(state.documents.find((d) => d.id === "doc-opt-link")?.applicationId, null);
  // Active app-only task reattached to parent student so it is not orphaned
  assert.equal(state.tasks.find((t) => t.id === "task-app-only-active")?.studentId, "stu-trash");
  assert.equal(state.tasks.find((t) => t.id === "task-app-only-active")?.applicationId, null);
  // Trashed task had applicationId cleared
  assert.equal(state.tasks.find((t) => t.id === "task-trash")?.applicationId, null);

  // 3. Permanently delete trashed task independently while linked student is still in Trash
  const taskDel = await service.permanentlyDeleteRecord(adminActor, "task", "task-trash");
  assert.deepEqual(taskDel, { deleted: true, entityType: "task", id: "task-trash" });
  assert.equal(state.tasks.some((t) => t.id === "task-trash"), false);
  // Task-only follow-up removed; shared student+task follow-up preserved with taskId cleared
  assert.equal(state.followUps.some((f) => f.id === "fu-task-only"), false);
  const sharedTaskStudentFu = state.followUps.find((f) => f.id === "fu-shared-task-student");
  assert.ok(sharedTaskStudentFu);
  assert.equal(sharedTaskStudentFu.taskId, null);
  assert.equal(sharedTaskStudentFu.studentId, "stu-trash");

  // 4. Student still cannot be deleted while active task and trashed document remain
  await assert.rejects(
    () => service.permanentlyDeleteRecord(adminActor, "student", "stu-trash"),
    (err: unknown) =>
      err instanceof ConflictException &&
      err.message.includes("1 active task(s)") &&
      err.message.includes("1 document(s) in Trash"),
  );

  // Remove remaining doc and trash+delete the reattached task, then student deletes cleanly
  await service.permanentlyDeleteRecord(adminActor, "document", "doc-opt-link");
  const activeTask = state.tasks.find((t) => t.id === "task-app-only-active")!;
  activeTask.archivedAt = archivedAt;
  await service.permanentlyDeleteRecord(adminActor, "task", "task-app-only-active");

  const stuDel = await service.permanentlyDeleteRecord(adminActor, "student", "stu-trash");
  assert.deepEqual(stuDel, { deleted: true, entityType: "student", id: "stu-trash" });
  assert.equal(state.students.some((s) => s.id === "stu-trash"), false);
  // Converted lead preserved with convertedStudentId unlinked
  assert.equal(state.leads.find((l) => l.id === "lead-converted")?.convertedStudentId, null);
  // Student-only follow-ups (including formerly shared task+student follow-up after task deletion) removed;
  // shared lead follow-up preserved with studentId unlinked.
  assert.equal(state.followUps.some((f) => f.id === "fu-student-only"), false);
  assert.equal(state.followUps.some((f) => f.id === "fu-shared-task-student"), false);
  const sharedLeadFu = state.followUps.find((f) => f.id === "fu-shared-student-lead");
  assert.ok(sharedLeadFu);
  assert.equal(sharedLeadFu.studentId, null);
  assert.equal(sharedLeadFu.leadId, "lead-converted");

  // 5. Unrelated records completely untouched
  assert.equal(state.students.some((s) => s.id === "stu-other"), true);
  assert.equal(state.applications.some((a) => a.id === "app-other"), true);
  assert.equal(state.documents.find((d) => d.id === "doc-other")?.applicationId, "app-other");
  assert.equal(state.tasks.find((t) => t.id === "task-other")?.studentId, "stu-other");
  assert.equal(state.leads.find((l) => l.id === "lead-other")?.convertedStudentId, "stu-other");
  assert.equal(state.followUps.some((f) => f.id === "fu-other"), true);
  assert.equal(auditLogs.at(-1)?.metadata.unlinkedConvertedLeads, 1);
  assert.equal(auditLogs.at(-1)?.metadata.unlinkedFollowUps, 1);
  assert.equal(auditLogs.at(-1)?.metadata.deletedFollowUps, 2);
});

test("listArchived exposes parentArchived for tasks linked to trashed student or application", async () => {
  const prisma = {
    user: { findMany: async () => [] },
    task: {
      count: async () => 1,
      findMany: async () => [
        {
          id: "task-1",
          title: "Submit passport",
          category: "Visa",
          status: "Pending",
          archivedAt: new Date("2026-12-27T12:00:00.000Z"),
          archivedByUserId: null,
          student: { fullName: "Aisha Khan", archivedAt: new Date("2026-12-27T10:00:00.000Z") },
          application: { reference: "APP-001", archivedAt: null },
        },
      ],
    },
  } as unknown as PrismaService;

  const service = new ArchiveService(
    prisma,
    new AccessScopeService(prisma),
    { delete: async () => {} } as unknown as DocumentStorageService,
  );
  const res = await service.listArchived(adminActor, { entityType: "task" });
  assert.equal(res.data[0].parentArchived, true);
  assert.equal(res.data[0].subtitle, "Visa · Pending · Aisha Khan · APP-001");
});

test("student permanent delete falls back cleanly when Document.archivedAt migration is pending", async () => {
  const prisma = {
    student: {
      findFirst: async () => ({ id: "stu-1", reference: "PEL-2026-0001", fullName: "Legacy Student" }),
    },
    application: { count: async () => 0 },
    task: { count: async () => 0 },
    lead: { count: async () => 0 },
    document: {
      count: async ({ where }: { where: Record<string, unknown> }) => {
        if ("archivedAt" in where) {
          throw new Error("Unknown column 'Document.archivedAt' in 'where clause'");
        }
        return 2;
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(prisma),
  } as unknown as PrismaService;

  const service = new ArchiveService(
    prisma,
    new AccessScopeService(prisma),
    { delete: async () => {} } as unknown as DocumentStorageService,
  );
  await assert.rejects(
    () => service.permanentlyDeleteRecord(adminActor, "student", "stu-1"),
    (err: unknown) =>
      err instanceof ConflictException && err.message.includes("2 linked document(s)"),
  );
});

test("permanent delete transaction failure propagates without logging audit entry", async () => {
  let auditCreated = false;
  const prisma = {
    application: {
      findFirst: async () => ({ id: "app-1", reference: "APP-1", university: "Uni", studentId: "stu-1" }),
      delete: async () => {
        throw new Error("DB write failed");
      },
    },
    document: { updateMany: async () => ({ count: 0 }) },
    task: { updateMany: async () => ({ count: 0 }) },
    userFavorite: { deleteMany: async () => ({ count: 0 }) },
    recentRecordView: { deleteMany: async () => ({ count: 0 }) },
    auditLog: {
      create: async () => {
        auditCreated = true;
        return {};
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(prisma),
  } as unknown as PrismaService;

  const service = new ArchiveService(
    prisma,
    new AccessScopeService(prisma),
    { delete: async () => {} } as unknown as DocumentStorageService,
  );
  await assert.rejects(
    () => service.permanentlyDeleteRecord(adminActor, "application", "app-1"),
    /DB write failed/,
  );
  assert.equal(auditCreated, false);
});

test("converted enquiry and student allow Trash in both orders, preserve links on restore, and protect active counterparts on permanent delete", async () => {
  const lead = {
    id: "lead-conv-1",
    organizationId: orgId,
    reference: "ENQ-2026-0050",
    fullName: "Ayesha Malik",
    status: "Converted",
    convertedStudentId: "stu-conv-1" as string | null,
    archivedAt: null as Date | null,
    archivedByUserId: null as string | null,
  };
  const student = {
    id: "stu-conv-1",
    organizationId: orgId,
    reference: "PEL-2026-0050",
    fullName: "Ayesha Malik",
    intendedDestination: "United Kingdom",
    sourceLeadId: "lead-conv-1" as string | null,
    archivedAt: null as Date | null,
    archivedByUserId: null as string | null,
  };

  let leadDeleted = false;
  let studentDeleted = false;
  let leadFindFirstCalls = 0;
  let studentFindFirstCalls = 0;

  const matchesDate = (val: Date | null, cond: unknown) => {
    if (cond === undefined) return true;
    if (cond === null) return val === null;
    if (typeof cond === "object" && cond !== null && "not" in cond && (cond as { not: unknown }).not === null) {
      return val !== null;
    }
    return true;
  };

  const prisma = {
    user: { findMany: async () => [] },
    student: {
      count: async ({ where }: { where: Record<string, unknown> }) =>
        !studentDeleted &&
        student.organizationId === where.organizationId &&
        matchesDate(student.archivedAt, where.archivedAt)
          ? 1
          : 0,
      findMany: async () =>
        !studentDeleted && student.archivedAt
          ? [
              {
                ...student,
                convertedFrom: !leadDeleted
                  ? { reference: lead.reference, archivedAt: lead.archivedAt }
                  : null,
              },
            ]
          : [],
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        studentFindFirstCalls += 1;
        return !studentDeleted &&
          student.id === where.id &&
          student.organizationId === where.organizationId &&
          matchesDate(student.archivedAt, where.archivedAt)
          ? {
              ...student,
              convertedFrom: !leadDeleted
                ? { reference: lead.reference, archivedAt: lead.archivedAt }
                : null,
            }
          : null;
      },
      update: async ({ data }: { data: { archivedAt: Date | null; archivedByUserId: string | null } }) => {
        student.archivedAt = data.archivedAt;
        student.archivedByUserId = data.archivedByUserId;
        return {
          id: student.id,
          fullName: student.fullName,
          archivedAt: student.archivedAt,
          archivedByUserId: student.archivedByUserId,
        };
      },
      delete: async () => {
        studentDeleted = true;
      },
    },
    lead: {
      count: async ({ where }: { where: Record<string, unknown> }) => {
        if (leadDeleted || lead.organizationId !== where.organizationId) return 0;
        if ("convertedStudentId" in where && lead.convertedStudentId !== where.convertedStudentId) return 0;
        return matchesDate(lead.archivedAt, where.archivedAt) ? 1 : 0;
      },
      findMany: async () =>
        !leadDeleted && lead.archivedAt
          ? [
              {
                ...lead,
                convertedStudent: !studentDeleted
                  ? { id: student.id, reference: student.reference, archivedAt: student.archivedAt }
                  : null,
              },
            ]
          : [],
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        leadFindFirstCalls += 1;
        const matchesId = !("id" in where) || lead.id === where.id;
        const matchesConverted =
          !("convertedStudentId" in where) ||
          lead.convertedStudentId === where.convertedStudentId;
        return !leadDeleted &&
          matchesId &&
          matchesConverted &&
          lead.organizationId === where.organizationId &&
          matchesDate(lead.archivedAt, where.archivedAt)
          ? {
              ...lead,
              convertedStudent: !studentDeleted
                ? { id: student.id, reference: student.reference, archivedAt: student.archivedAt }
                : null,
            }
          : null;
      },
      update: async ({ data }: { data: { archivedAt: Date | null; archivedByUserId: string | null } }) => {
        lead.archivedAt = data.archivedAt;
        lead.archivedByUserId = data.archivedByUserId;
        return {
          id: lead.id,
          fullName: lead.fullName,
          archivedAt: lead.archivedAt,
          archivedByUserId: lead.archivedByUserId,
        };
      },
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: { convertedStudentId: string | null } }) => {
        if (
          !leadDeleted &&
          lead.organizationId === where.organizationId &&
          lead.convertedStudentId === where.convertedStudentId &&
          matchesDate(lead.archivedAt, where.archivedAt)
        ) {
          lead.convertedStudentId = data.convertedStudentId;
          return { count: 1 };
        }
        return { count: 0 };
      },
      delete: async () => {
        leadDeleted = true;
      },
    },
    application: { count: async () => 0, findMany: async () => [] },
    document: { count: async () => 0, findMany: async () => [] },
    task: { count: async () => 0, findMany: async () => [] },
    followUp: {
      count: async () => 0,
      updateMany: async () => ({ count: 0 }),
      deleteMany: async () => ({ count: 0 }),
    },
    userFavorite: { deleteMany: async () => ({ count: 0 }) },
    recentRecordView: { deleteMany: async () => ({ count: 0 }) },
    auditLog: { create: async () => ({}) },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(prisma),
  } as unknown as PrismaService;

  const service = new ArchiveService(
    prisma,
    new AccessScopeService(prisma),
    { delete: async () => {} } as unknown as DocumentStorageService,
  );

  const controller = new ArchiveController(service);
  const otherOrgAdmin: AuthenticatedUser = {
    ...adminActor,
    organizationId: "99999999-9999-4999-8999-999999999999",
  };

  // RBAC and org isolation remain enforced on soft delete
  await assert.rejects(
    () => controller.archiveRecord(employeeActor, "lead", lead.id),
    ForbiddenException,
  );
  await assert.rejects(
    () => controller.archiveRecord(otherOrgAdmin, "student", student.id),
    NotFoundException,
  );
  await assert.rejects(
    () => controller.archiveRecord(otherOrgAdmin, "lead", lead.id),
    NotFoundException,
  );

  // Order 1: Move converted student to Trash -> enquiry stays active, untouched, not even queried
  leadFindFirstCalls = 0;
  await controller.archiveRecord(adminActor, "student", student.id);
  assert.equal(leadFindFirstCalls, 0, "archiving a student must not query its originating enquiry");
  assert.ok(student.archivedAt);
  assert.equal(lead.archivedAt, null, "archiving student must not auto-trash originating enquiry");
  assert.equal(student.sourceLeadId, lead.id);
  assert.equal(lead.convertedStudentId, student.id);

  // Permanent deletion of trashed student is blocked while originating enquiry is active
  await assert.rejects(
    () => service.permanentlyDeleteRecord(adminActor, "student", student.id),
    (err: unknown) =>
      err instanceof ConflictException &&
      err.message.includes("1 active originating enquiry(ies)"),
  );
  assert.equal(lead.convertedStudentId, student.id, "active enquiry link must remain intact");

  // Move originating enquiry to Trash while student is already in Trash -> student not queried
  studentFindFirstCalls = 0;
  await controller.archiveRecord(adminActor, "lead", lead.id);
  assert.equal(studentFindFirstCalls, 0, "archiving an enquiry must not query its converted student");
  assert.ok(lead.archivedAt);
  assert.equal(student.sourceLeadId, lead.id);
  assert.equal(lead.convertedStudentId, student.id);

  // Trash listing marks linked counterparts as archived
  const trashedList = await service.listArchived(adminActor);
  const trashedStuItem = trashedList.data.find((i) => i.entityType === "student");
  const trashedLeadItem = trashedList.data.find((i) => i.entityType === "lead");
  assert.equal(trashedStuItem?.linkedRecordArchived, true);
  assert.equal(trashedStuItem?.linkedEntityType, "lead");
  assert.equal(trashedLeadItem?.linkedRecordArchived, true);
  assert.equal(trashedLeadItem?.linkedEntityType, "student");

  // Restore student while enquiry remains in Trash -> preserves link and reports warning metadata
  const restoredStudent = await service.restoreRecord(adminActor, "student", student.id);
  assert.equal(student.archivedAt, null);
  assert.ok(lead.archivedAt);
  assert.equal(student.sourceLeadId, lead.id);
  assert.equal(lead.convertedStudentId, student.id);
  assert.equal((restoredStudent as { linkedRecordArchived?: boolean }).linkedRecordArchived, true);
  assert.equal((restoredStudent as { linkedEntityType?: string }).linkedEntityType, "lead");

  // Permanent deletion of trashed enquiry is blocked while converted student is active
  await assert.rejects(
    () => service.permanentlyDeleteRecord(adminActor, "lead", lead.id),
    (err: unknown) =>
      err instanceof ConflictException &&
      err.message.includes(`active converted student ${student.reference}`),
  );
  assert.equal(leadDeleted, false);

  // Order 2: Restore enquiry, trash enquiry FIRST while student is active, then trash student
  await service.restoreRecord(adminActor, "lead", lead.id);
  assert.equal(lead.archivedAt, null);
  await service.archiveRecord(adminActor, "lead", lead.id);
  assert.ok(lead.archivedAt);
  assert.equal(student.archivedAt, null, "archiving enquiry must not auto-trash converted student");
  await service.archiveRecord(adminActor, "student", student.id);
  assert.ok(student.archivedAt);

  // Restoring enquiry while student remains in Trash preserves relationship and reports linkedRecordArchived
  const restoredLead = await service.restoreRecord(adminActor, "lead", lead.id);
  assert.equal(lead.archivedAt, null);
  assert.ok(student.archivedAt);
  assert.equal(student.sourceLeadId, lead.id);
  assert.equal(lead.convertedStudentId, student.id);
  assert.equal((restoredLead as { linkedRecordArchived?: boolean }).linkedRecordArchived, true);
  assert.equal((restoredLead as { linkedEntityType?: string }).linkedEntityType, "student");

  // When both are in Trash and no dependents exist, permanent delete succeeds cleanly
  await service.archiveRecord(adminActor, "lead", lead.id);
  const delLead = await service.permanentlyDeleteRecord(adminActor, "lead", lead.id);
  assert.deepEqual(delLead, { deleted: true, entityType: "lead", id: lead.id });
  assert.equal(leadDeleted, true);
  const delStu = await service.permanentlyDeleteRecord(adminActor, "student", student.id);
  assert.deepEqual(delStu, { deleted: true, entityType: "student", id: student.id });
  assert.equal(studentDeleted, true);
});
