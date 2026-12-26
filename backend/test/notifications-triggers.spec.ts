import assert from "node:assert/strict";
import test from "node:test";
import { DocumentStatus, StudentStatus, TaskStatus, UserStatus } from "../src/generated/prisma/client";
import { AccessScopeService } from "../src/auth/access-scope.service";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import { SYSTEM_ROLE_KEYS } from "../src/auth/rbac-catalog";
import { ApplicationsService } from "../src/applications/applications.service";
import { ReferenceSequenceService } from "../src/common/reference-sequence.service";
import { DocumentsService } from "../src/documents/documents.service";
import { LeadsService } from "../src/leads/leads.service";
import { NotificationsService } from "../src/notifications/notifications.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { DocumentStorageService } from "../src/storage/document-storage.service";
import { StudentsService } from "../src/students/students.service";

const orgId = "11111111-1111-4111-8111-111111111111";
const adminId = "22222222-2222-4222-8222-222222222222";
const assigneeId = "33333333-3333-4333-8333-333333333333";
const uploaderId = "44444444-4444-4444-8444-444444444444";

const adminActor: AuthenticatedUser = {
  id: adminId,
  organizationId: orgId,
  email: "admin@pel.test",
  firstName: "Admin",
  lastName: "User",
  phone: null,
  roles: [{ id: "role-admin", key: SYSTEM_ROLE_KEYS.ADMIN, name: "Administrator" }],
  permissions: [],
  sessionId: "55555555-5555-4555-8555-555555555555",
};

const assigneeActor: AuthenticatedUser = {
  id: assigneeId,
  organizationId: orgId,
  email: "counsellor@pel.test",
  firstName: "Staff",
  lastName: "Member",
  phone: null,
  roles: [{ id: "role-emp", key: SYSTEM_ROLE_KEYS.EMPLOYEE, name: "Employee" }],
  permissions: ["students.view", "students.view.assigned"],
  sessionId: "66666666-6666-4666-8666-666666666666",
};

test("notifySafe validates active recipient, respects preferences, deduplicates, and swallows DB errors", async () => {
  const created: Record<string, unknown>[] = [];
  let userLookup: Record<string, unknown> | null = {
    id: assigneeId,
    preferences: { notifications: { newStudentAssignments: true } },
  };
  let shouldFailCreate = false;

  const prisma = {
    user: {
      findFirst: async () => userLookup,
    },
    notification: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        return created.find(
          (row) =>
            row.organizationId === where.organizationId &&
            row.userId === where.userId &&
            row.title === where.title &&
            row.entityType === where.entityType &&
            row.entityId === where.entityId &&
            (!where.message || row.message === where.message),
        )
          ? { id: "existing" }
          : null;
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        if (shouldFailCreate) {
          throw new Error("DB temporary failure");
        }
        const row = { id: `notif-${created.length + 1}`, isRead: false, readAt: null, createdAt: new Date(), ...data };
        created.push(row);
        return row;
      },
    },
  } as unknown as PrismaService;

  const service = new NotificationsService(prisma);

  // First notification succeeds
  const first = await service.notifySafe({
    organizationId: orgId,
    userId: assigneeId,
    title: "New student assigned",
    message: "Student STU-001 has been assigned to you.",
    entityType: "Student",
    entityId: "stu-1",
    preferenceKey: "newStudentAssignments",
    dedupeMatchMessage: true,
  });
  assert.ok(first);
  assert.equal(created.length, 1);

  // Identical repeat is deduplicated
  const duplicate = await service.notifySafe({
    organizationId: orgId,
    userId: assigneeId,
    title: "New student assigned",
    message: "Student STU-001 has been assigned to you.",
    entityType: "Student",
    entityId: "stu-1",
    preferenceKey: "newStudentAssignments",
    dedupeMatchMessage: true,
  });
  assert.equal(duplicate, null);
  assert.equal(created.length, 1);

  // Opted-out preference skips creation
  userLookup = {
    id: assigneeId,
    preferences: { notifications: { newStudentAssignments: false } },
  };
  const muted = await service.notifySafe({
    organizationId: orgId,
    userId: assigneeId,
    title: "New student assigned",
    message: "Student STU-002 has been assigned to you.",
    entityType: "Student",
    entityId: "stu-2",
    preferenceKey: "newStudentAssignments",
  });
  assert.equal(muted, null);

  // Missing/inactive/cross-org user skips creation
  userLookup = null;
  const inactive = await service.notifySafe({
    organizationId: orgId,
    userId: "other-org-user",
    title: "New student assigned",
    message: "Student STU-003 has been assigned to you.",
    entityType: "Student",
    entityId: "stu-3",
  });
  assert.equal(inactive, null);

  // DB failure is swallowed safely
  userLookup = { id: assigneeId, preferences: null };
  shouldFailCreate = true;
  const failed = await service.notifySafe({
    organizationId: orgId,
    userId: assigneeId,
    title: "New student assigned",
    message: "Student STU-004 has been assigned to you.",
    entityType: "Student",
    entityId: "stu-4",
  });
  assert.equal(failed, null);
  assert.equal(created.length, 1);
});

test("syncOverdueTaskNotifications scopes to actor, excludes archived, and deduplicates repeats", async () => {
  let capturedWhere: Record<string, unknown> | undefined;
  const created: Record<string, unknown>[] = [];
  const prisma = {
    user: {
      findFirst: async () => ({ id: assigneeId, preferences: null }),
    },
    task: {
      findMany: async ({ where }: { where: Record<string, unknown> }) => {
        capturedWhere = where;
        return [
          {
            id: "task-overdue-1",
            title: "Verify transcript",
            category: "Documents",
            dueAt: new Date("2026-12-01T12:00:00.000Z"),
          },
        ];
      },
    },
    notification: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) =>
        created.some((row) => row.entityId === where.entityId && row.userId === where.userId)
          ? { id: "existing" }
          : null,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        created.push(data);
        return { id: "n-1", ...data };
      },
    },
  } as unknown as PrismaService;

  const service = new NotificationsService(prisma);
  const firstCount = await service.syncOverdueTaskNotifications(assigneeActor, true);
  const secondCount = await service.syncOverdueTaskNotifications(assigneeActor, true);

  assert.equal(firstCount, 1);
  assert.equal(secondCount, 0);
  assert.equal(capturedWhere?.organizationId, orgId);
  assert.equal(capturedWhere?.assignedEmployeeId, assigneeId);
  assert.equal(capturedWhere?.archivedAt, null);
  assert.deepEqual(capturedWhere?.status, {
    in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS],
  });
  assert.equal(created.length, 1);
  assert.equal(created[0].title, "Overdue task reminder");
});

test("student, lead, application, and document services emit safe post-transaction notifications", async () => {
  const sent: Record<string, unknown>[] = [];
  const mockNotifications = {
    notifySafe: async (input: Record<string, unknown>) => {
      sent.push(input);
      return { id: `notif-${sent.length}` };
    },
  } as unknown as NotificationsService;

  const studentPrisma = {
    user: { findFirst: async () => ({ id: assigneeId, status: UserStatus.ACTIVE }) },
    customFieldDefinition: { findMany: async () => [] },
    student: {
      create: async () => ({ id: "stu-1" }),
      findFirstOrThrow: async () => ({
        id: "stu-1",
        reference: "STU-101",
        status: StudentStatus.NEW_ENQUIRY,
      }),
    },
    auditLog: { create: async () => ({}) },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(studentPrisma),
  } as unknown as PrismaService;
  const seq = { next: async () => "STU-101" } as unknown as ReferenceSequenceService;

  await new StudentsService(
    studentPrisma,
    new AccessScopeService(studentPrisma),
    seq,
    mockNotifications,
  ).create(adminActor, {
    fullName: "Private Name",
    email: "private@example.test",
    phone: "+923000000000",
    dateOfBirth: "2000-01-01",
    city: "Lahore",
    educationLevel: "Bachelors",
    previousQualification: "FSc",
    academicScore: "85%",
    intendedDestination: "UK",
    intendedDegree: "Masters",
    preferredSubject: "CS",
    assignedEmployeeId: assigneeId,
  } as never);

  const leadPrisma = {
    user: { findFirst: async () => ({ id: assigneeId, status: UserStatus.ACTIVE }) },
    lead: {
      create: async () => ({ id: "lead-1", fullName: "Lead Name", reference: "ENQ-201" }),
      findFirstOrThrow: async () => ({ id: "lead-1", reference: "ENQ-201" }),
    },
    auditLog: { create: async () => ({}) },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(leadPrisma),
  } as unknown as PrismaService;
  const leadSeq = { next: async () => "ENQ-201" } as unknown as ReferenceSequenceService;

  await new LeadsService(
    leadPrisma,
    new AccessScopeService(leadPrisma),
    leadSeq,
    mockNotifications,
  ).create(adminActor, {
    fullName: "Lead Private",
    phone: "+923001111111",
    email: "lead@example.test",
    city: "Islamabad",
    intendedDestination: "Germany",
    intendedDegree: "Masters",
    preferredSubject: "AI",
    currentEducation: "BS",
    academicScore: "3.5",
    source: "Website",
    assignedEmployeeId: assigneeId,
  } as never);

  const appPrisma = {
    application: {
      findFirst: async () => ({
        id: "app-1",
        reference: "APP-301",
        status: "Draft",
        assignedEmployeeId: assigneeId,
      }),
      update: async () => ({}),
      findFirstOrThrow: async () => ({ id: "app-1", reference: "APP-301", status: "Submitted" }),
    },
    applicationStatusHistory: { create: async () => ({}) },
    auditLog: { create: async () => ({}) },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(appPrisma),
  } as unknown as PrismaService;

  const appsService = new ApplicationsService(
    appPrisma,
    new AccessScopeService(appPrisma),
    seq,
    mockNotifications,
  );
  // No-op status update should NOT notify
  await appsService.update(adminActor, "app-1", { status: "Draft" });
  // Real status transition should notify assignee
  await appsService.update(adminActor, "app-1", { status: "Submitted" });

  const docPrisma = {
    document: {
      findFirst: async () => ({
        id: "doc-1",
        studentId: "stu-1",
        status: DocumentStatus.UPLOADED,
        category: "Passport",
        uploadedByUserId: uploaderId,
        student: { reference: "STU-101", assignedEmployeeId: assigneeId },
      }),
      update: async () => ({}),
      findFirstOrThrow: async () => ({ id: "doc-1", status: DocumentStatus.APPROVED }),
    },
    documentStatusHistory: { create: async () => ({}) },
    auditLog: { create: async () => ({}) },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(docPrisma),
  } as unknown as PrismaService;

  await new DocumentsService(
    docPrisma,
    new AccessScopeService(docPrisma),
    {} as DocumentStorageService,
    mockNotifications,
  ).update(adminActor, "doc-1", { status: DocumentStatus.APPROVED });

  // Verify exact recipients & zero PII leakage (no email/phone/fullName)
  assert.equal(sent.length, 5);
  assert.equal(sent[0].userId, assigneeId);
  assert.equal(sent[0].entityType, "Student");
  assert.ok(!String(sent[0].message).includes("private@example.test"));
  assert.ok(!String(sent[0].message).includes("Private Name"));

  assert.equal(sent[1].userId, assigneeId);
  assert.equal(sent[1].entityType, "Lead");
  assert.ok(!String(sent[1].message).includes("lead@example.test"));

  assert.equal(sent[2].userId, assigneeId);
  assert.equal(sent[2].entityType, "Application");
  assert.ok(String(sent[2].message).includes("Draft to Submitted"));

  const docRecipients = sent
    .filter((item) => item.entityType === "Document")
    .map((item) => item.userId)
    .sort();
  assert.deepEqual(docRecipients, [assigneeId, uploaderId].sort());
});
