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
    followUp: { count: async () => 0 },
    lead: { count: async () => 0 },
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
