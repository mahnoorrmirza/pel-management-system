import assert from "node:assert/strict";
import test from "node:test";
import {
  DocumentStatus,
  TaskPriority,
  TaskStatus,
  VisaStatus,
} from "../src/generated/prisma/client";
import { AccessScopeService } from "../src/auth/access-scope.service";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import { SYSTEM_ROLE_KEYS } from "../src/auth/rbac-catalog";
import { ApplicationsService } from "../src/applications/applications.service";
import { ReferenceSequenceService } from "../src/common/reference-sequence.service";
import { DocumentsService } from "../src/documents/documents.service";
import { LeadsService } from "../src/leads/leads.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { DocumentStorageService } from "../src/storage/document-storage.service";
import { TasksService } from "../src/tasks/tasks.service";

const orgId = "11111111-1111-4111-8111-111111111111";
const actorId = "22222222-2222-4222-8222-222222222222";
const studentId = "33333333-3333-4333-8333-333333333333";
const appId = "44444444-4444-4444-8444-444444444444";
const taskId = "55555555-5555-4555-8555-555555555555";
const leadId = "66666666-6666-4666-8666-666666666666";
const docId = "77777777-7777-4777-8777-777777777777";

const actor: AuthenticatedUser = {
  id: actorId,
  organizationId: orgId,
  email: "admin@pel.test",
  firstName: "Admin",
  lastName: "User",
  phone: null,
  roles: [{ id: "role-admin", key: SYSTEM_ROLE_KEYS.ADMIN, name: "Administrator" }],
  permissions: [],
  sessionId: "88888888-8888-4888-8888-888888888888",
};

const scopeStub = {
  buildRecordWhere: async () => ({}),
  assertCanAssignTo: async () => undefined,
  getTeamUserIds: async () => [actorId],
} as unknown as AccessScopeService;

const sequencesStub = {
  next: async (_tx: unknown, _orgId: string, kind: string) =>
    kind === "application" ? "APP-2026-0001" : "LD-2026-0001",
} as unknown as ReferenceSequenceService;

test("TasksService.create writes taskStatusHistory flat inside the transaction", async () => {
  const calls: string[] = [];
  const taskCreates: Array<Record<string, unknown>> = [];
  const historyCreates: Array<Record<string, unknown>> = [];
  const auditCreates: Array<Record<string, unknown>> = [];

  const tx = {
    task: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.task.create");
        taskCreates.push(data);
        return { id: taskId, title: data.title };
      },
      findFirstOrThrow: async () => {
        calls.push("tx.task.findFirstOrThrow");
        return { id: taskId, organizationId: orgId, title: "Collect bank statement" };
      },
    },
    taskStatusHistory: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.taskStatusHistory.create");
        historyCreates.push(data);
        return { id: "hist-1" };
      },
    },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.auditLog.create");
        auditCreates.push(data);
        return { id: "audit-1" };
      },
    },
  };

  const prisma = {
    user: {
      findFirst: async () => ({ id: actorId }),
    },
    student: {
      findFirst: async () => ({ id: studentId }),
    },
    $transaction: async <T>(fn: (transaction: typeof tx) => Promise<T>) => fn(tx),
  } as unknown as PrismaService;

  const service = new TasksService(prisma, scopeStub);
  await service.create(actor, {
    title: "Collect bank statement",
    category: "Documents",
    priority: TaskPriority.HIGH,
    status: TaskStatus.IN_PROGRESS,
    dueAt: "2027-01-12T10:00:00.000Z",
    studentId,
  });

  assert.equal(taskCreates.length, 1);
  assert.equal("statusHistory" in taskCreates[0], false);
  assert.deepEqual(historyCreates, [
    {
      organizationId: orgId,
      taskId,
      status: TaskStatus.IN_PROGRESS,
      note: "Task created",
      changedById: actorId,
    },
  ]);
  assert.equal(auditCreates.length, 1);
  assert.equal(auditCreates[0].action, "task.created");
  assert.deepEqual(calls, [
    "tx.task.create",
    "tx.taskStatusHistory.create",
    "tx.auditLog.create",
    "tx.task.findFirstOrThrow",
  ]);
});

test("ApplicationsService.create without deadlines writes applicationStatusHistory flat and skips createMany", async () => {
  const calls: string[] = [];
  const appCreates: Array<Record<string, unknown>> = [];
  const historyCreates: Array<Record<string, unknown>> = [];
  const deadlineBatches: Array<Array<Record<string, unknown>>> = [];
  const auditCreates: Array<Record<string, unknown>> = [];

  const tx = {
    application: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.application.create");
        appCreates.push(data);
        return { id: appId, reference: "APP-2026-0001" };
      },
      findFirstOrThrow: async () => {
        calls.push("tx.application.findFirstOrThrow");
        return { id: appId, reference: "APP-2026-0001" };
      },
    },
    applicationStatusHistory: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.applicationStatusHistory.create");
        historyCreates.push(data);
        return { id: "app-hist-1" };
      },
    },
    applicationDeadline: {
      createMany: async ({ data }: { data: Array<Record<string, unknown>> }) => {
        calls.push("tx.applicationDeadline.createMany");
        deadlineBatches.push(data);
        return { count: data.length };
      },
    },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.auditLog.create");
        auditCreates.push(data);
        return { id: "audit-1" };
      },
    },
  };

  const prisma = {
    student: {
      findFirst: async () => ({ id: studentId, assignedEmployeeId: actorId }),
    },
    user: {
      findFirst: async () => ({ id: actorId }),
    },
    $transaction: async <T>(fn: (transaction: typeof tx) => Promise<T>) => fn(tx),
  } as unknown as PrismaService;

  const service = new ApplicationsService(prisma, scopeStub, sequencesStub);
  await service.create(actor, {
    studentId,
    country: "United Kingdom",
    university: "University of Leeds",
    program: "MSc Data Science",
    intake: "September 2027",
    visaStatus: VisaStatus.NOT_STARTED,
  });

  assert.equal(appCreates.length, 1);
  assert.equal("statusHistory" in appCreates[0], false);
  assert.equal("deadlines" in appCreates[0], false);
  assert.deepEqual(historyCreates, [
    {
      organizationId: orgId,
      applicationId: appId,
      status: "Draft",
      note: "Application created",
      changedById: actorId,
    },
  ]);
  assert.equal(deadlineBatches.length, 0);
  assert.equal(auditCreates.length, 1);
  assert.equal(auditCreates[0].action, "application.created");
  assert.deepEqual(calls, [
    "tx.application.create",
    "tx.applicationStatusHistory.create",
    "tx.auditLog.create",
    "tx.application.findFirstOrThrow",
  ]);
});

test("ApplicationsService.create with deadlines writes applicationStatusHistory and applicationDeadline flat inside transaction", async () => {
  const calls: string[] = [];
  const appCreates: Array<Record<string, unknown>> = [];
  const historyCreates: Array<Record<string, unknown>> = [];
  const deadlineBatches: Array<Array<Record<string, unknown>>> = [];
  const auditCreates: Array<Record<string, unknown>> = [];

  const tx = {
    application: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.application.create");
        appCreates.push(data);
        return { id: appId, reference: "APP-2026-0001" };
      },
      findFirstOrThrow: async () => {
        calls.push("tx.application.findFirstOrThrow");
        return { id: appId, reference: "APP-2026-0001" };
      },
    },
    applicationStatusHistory: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.applicationStatusHistory.create");
        historyCreates.push(data);
        return { id: "app-hist-1" };
      },
    },
    applicationDeadline: {
      createMany: async ({ data }: { data: Array<Record<string, unknown>> }) => {
        calls.push("tx.applicationDeadline.createMany");
        deadlineBatches.push(data);
        return { count: data.length };
      },
    },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.auditLog.create");
        auditCreates.push(data);
        return { id: "audit-1" };
      },
    },
  };

  const prisma = {
    student: {
      findFirst: async () => ({ id: studentId, assignedEmployeeId: actorId }),
    },
    user: {
      findFirst: async () => ({ id: actorId }),
    },
    $transaction: async <T>(fn: (transaction: typeof tx) => Promise<T>) => fn(tx),
  } as unknown as PrismaService;

  const service = new ApplicationsService(prisma, scopeStub, sequencesStub);
  await service.create(actor, {
    studentId,
    country: "United Kingdom",
    university: "University of Leeds",
    program: "MSc Data Science",
    intake: "September 2027",
    status: "Submitted",
    deadlines: [
      { label: "CAS Deposit", dueDate: "2027-02-15" },
      { label: "Visa Filing", dueDate: "2027-03-01" },
    ],
  });

  assert.equal(appCreates.length, 1);
  assert.equal("statusHistory" in appCreates[0], false);
  assert.equal("deadlines" in appCreates[0], false);
  assert.deepEqual(historyCreates, [
    {
      organizationId: orgId,
      applicationId: appId,
      status: "Submitted",
      note: "Application created",
      changedById: actorId,
    },
  ]);
  assert.deepEqual(deadlineBatches, [
    [
      {
        organizationId: orgId,
        applicationId: appId,
        label: "CAS Deposit",
        dueDate: new Date("2027-02-15T00:00:00.000Z"),
      },
      {
        organizationId: orgId,
        applicationId: appId,
        label: "Visa Filing",
        dueDate: new Date("2027-03-01T00:00:00.000Z"),
      },
    ],
  ]);
  assert.equal(auditCreates.length, 1);
  assert.equal(auditCreates[0].action, "application.created");
  assert.deepEqual(calls, [
    "tx.application.create",
    "tx.applicationStatusHistory.create",
    "tx.applicationDeadline.createMany",
    "tx.auditLog.create",
    "tx.application.findFirstOrThrow",
  ]);
});

test("LeadsService.create without followUpDate skips task and taskStatusHistory creation", async () => {
  const calls: string[] = [];
  const taskCreates: Array<Record<string, unknown>> = [];
  const historyCreates: Array<Record<string, unknown>> = [];
  const auditCreates: Array<Record<string, unknown>> = [];

  const tx = {
    lead: {
      create: async () => {
        calls.push("tx.lead.create");
        return { id: leadId, fullName: "Amina Khan", reference: "LD-2026-0001" };
      },
      findFirstOrThrow: async () => {
        calls.push("tx.lead.findFirstOrThrow");
        return { id: leadId, reference: "LD-2026-0001" };
      },
    },
    task: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        taskCreates.push(data);
        return { id: taskId };
      },
    },
    taskStatusHistory: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        historyCreates.push(data);
        return { id: "hist-1" };
      },
    },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.auditLog.create");
        auditCreates.push(data);
        return { id: "audit-1" };
      },
    },
  };

  const prisma = {
    user: {
      findFirst: async () => ({ id: actorId }),
    },
    $transaction: async <T>(fn: (transaction: typeof tx) => Promise<T>) => fn(tx),
  } as unknown as PrismaService;

  const service = new LeadsService(prisma, scopeStub, sequencesStub);
  await service.create(actor, {
    fullName: "Amina Khan",
    phone: "+923001112233",
    email: "amina@example.com",
    city: "Lahore",
    intendedDestination: "United Kingdom",
    intendedDegree: "Masters",
    preferredSubject: "Computer Science",
    currentEducation: "BSc CS",
    academicScore: "3.7 GPA",
    source: "Website",
  });

  assert.equal(taskCreates.length, 0);
  assert.equal(historyCreates.length, 0);
  assert.equal(auditCreates.length, 1);
  assert.equal(auditCreates[0].action, "lead.created");
  assert.deepEqual(calls, [
    "tx.lead.create",
    "tx.auditLog.create",
    "tx.lead.findFirstOrThrow",
  ]);
});

test("LeadsService.create with followUpDate creates synced task and flat taskStatusHistory inside transaction", async () => {
  const calls: string[] = [];
  const taskCreates: Array<Record<string, unknown>> = [];
  const historyCreates: Array<Record<string, unknown>> = [];
  const leadUpdates: Array<Record<string, unknown>> = [];
  const auditCreates: Array<Record<string, unknown>> = [];

  const tx = {
    lead: {
      create: async () => {
        calls.push("tx.lead.create");
        return { id: leadId, fullName: "Amina Khan", reference: "LD-2026-0001" };
      },
      update: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.lead.update");
        leadUpdates.push(data);
        return { id: leadId };
      },
      findFirstOrThrow: async () => {
        calls.push("tx.lead.findFirstOrThrow");
        return { id: leadId, reference: "LD-2026-0001", followUpTaskId: taskId };
      },
    },
    task: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.task.create");
        taskCreates.push(data);
        return { id: taskId };
      },
    },
    taskStatusHistory: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.taskStatusHistory.create");
        historyCreates.push(data);
        return { id: "hist-1" };
      },
    },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.auditLog.create");
        auditCreates.push(data);
        return { id: "audit-1" };
      },
    },
  };

  const prisma = {
    user: {
      findFirst: async () => ({ id: actorId }),
    },
    $transaction: async <T>(fn: (transaction: typeof tx) => Promise<T>) => fn(tx),
  } as unknown as PrismaService;

  const service = new LeadsService(prisma, scopeStub, sequencesStub);
  await service.create(actor, {
    fullName: "Amina Khan",
    phone: "+923001112233",
    email: "amina@example.com",
    city: "Lahore",
    intendedDestination: "United Kingdom",
    intendedDegree: "Masters",
    preferredSubject: "Computer Science",
    currentEducation: "BSc CS",
    academicScore: "3.7 GPA",
    source: "Website",
    followUpDate: "2027-01-20",
  });

  assert.equal(taskCreates.length, 1);
  assert.equal("statusHistory" in taskCreates[0], false);
  assert.deepEqual(historyCreates, [
    {
      organizationId: orgId,
      taskId,
      status: TaskStatus.PENDING,
      changedById: actorId,
      note: "Automatically synced from enquiry follow-up date",
    },
  ]);
  assert.deepEqual(leadUpdates, [{ followUpTaskId: taskId }]);
  assert.equal(auditCreates.length, 1);
  assert.equal(auditCreates[0].action, "lead.created");
  assert.deepEqual(calls, [
    "tx.lead.create",
    "tx.task.create",
    "tx.taskStatusHistory.create",
    "tx.lead.update",
    "tx.auditLog.create",
    "tx.lead.findFirstOrThrow",
  ]);
});

test("LeadsService.update clearing followUpDate cancels linked task and writes flat taskStatusHistory", async () => {
  const calls: string[] = [];
  const taskUpdates: Array<Record<string, unknown>> = [];
  const historyCreates: Array<Record<string, unknown>> = [];
  const leadUpdates: Array<Record<string, unknown>> = [];
  const auditCreates: Array<Record<string, unknown>> = [];

  const tx = {
    lead: {
      update: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.lead.update");
        leadUpdates.push(data);
        return { id: leadId, fullName: "Amina Khan" };
      },
      findFirstOrThrow: async () => {
        calls.push("tx.lead.findFirstOrThrow");
        return { id: leadId, reference: "LD-2026-0001", followUpTaskId: null };
      },
    },
    task: {
      findFirst: async () => {
        calls.push("tx.task.findFirst");
        return { id: taskId, status: TaskStatus.PENDING };
      },
      update: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.task.update");
        taskUpdates.push(data);
        return { id: taskId };
      },
    },
    taskStatusHistory: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.taskStatusHistory.create");
        historyCreates.push(data);
        return { id: "hist-cancel" };
      },
    },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.auditLog.create");
        auditCreates.push(data);
        return { id: "audit-1" };
      },
    },
  };

  const prisma = {
    lead: {
      findFirst: async () => ({
        id: leadId,
        reference: "LD-2026-0001",
        fullName: "Amina Khan",
        assignedEmployeeId: actorId,
        followUpTaskId: taskId,
        convertedStudentId: null,
      }),
    },
    $transaction: async <T>(fn: (transaction: typeof tx) => Promise<T>) => fn(tx),
  } as unknown as PrismaService;

  const service = new LeadsService(prisma, scopeStub, sequencesStub);
  await service.update(actor, leadId, { followUpDate: null });

  assert.equal(taskUpdates.length, 1);
  assert.deepEqual(taskUpdates[0], { status: TaskStatus.CANCELLED });
  assert.equal("statusHistory" in taskUpdates[0], false);
  assert.deepEqual(historyCreates, [
    {
      organizationId: orgId,
      taskId,
      status: TaskStatus.CANCELLED,
      changedById: actorId,
      note: "Cancelled because enquiry follow-up date was cleared",
    },
  ]);
  assert.deepEqual(leadUpdates[1], { followUpTaskId: null });
  assert.equal(auditCreates.length, 1);
  assert.equal(auditCreates[0].action, "lead.updated");
  assert.deepEqual(calls, [
    "tx.lead.update",
    "tx.task.findFirst",
    "tx.task.update",
    "tx.taskStatusHistory.create",
    "tx.lead.update",
    "tx.auditLog.create",
    "tx.lead.findFirstOrThrow",
  ]);
});

test("DocumentsService.upload writes documentStatusHistory flat inside the transaction", async () => {
  const calls: string[] = [];
  const docCreates: Array<Record<string, unknown>> = [];
  const historyCreates: Array<Record<string, unknown>> = [];
  const auditCreates: Array<Record<string, unknown>> = [];

  const tx = {
    document: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.document.create");
        docCreates.push(data);
        return { id: docId };
      },
      findFirstOrThrow: async () => {
        calls.push("tx.document.findFirstOrThrow");
        return { id: docId, organizationId: orgId, status: DocumentStatus.UPLOADED };
      },
    },
    documentStatusHistory: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.documentStatusHistory.create");
        historyCreates.push(data);
        return { id: "doc-hist-1" };
      },
    },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("tx.auditLog.create");
        auditCreates.push(data);
        return { id: "audit-1" };
      },
    },
  };

  const prisma = {
    student: {
      findFirst: async () => ({ id: studentId, reference: "PEL-2026-0001" }),
    },
    $transaction: async <T>(fn: (transaction: typeof tx) => Promise<T>) => fn(tx),
  } as unknown as PrismaService;

  const storageStub = {
    save: async () => ({
      originalName: "passport.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1024,
      sha256: "abc123",
      storageProvider: "local",
      storageKey: "org/passport.pdf",
    }),
    delete: async () => undefined,
  } as unknown as DocumentStorageService;

  const service = new DocumentsService(prisma, scopeStub, storageStub);
  await service.upload(
    actor,
    {
      studentId,
      category: "Passport",
      description: "Front and back scan",
    },
    {
      originalname: "passport.pdf",
      mimetype: "application/pdf",
      buffer: Buffer.from("pdf"),
      size: 1024,
    },
  );

  assert.equal(docCreates.length, 1);
  assert.equal("statusHistory" in docCreates[0], false);
  assert.deepEqual(historyCreates, [
    {
      organizationId: orgId,
      documentId: docId,
      status: DocumentStatus.UPLOADED,
      note: "Document uploaded",
      changedById: actorId,
    },
  ]);
  assert.equal(auditCreates.length, 1);
  assert.equal(auditCreates[0].action, "document.uploaded");
  assert.deepEqual(calls, [
    "tx.document.create",
    "tx.documentStatusHistory.create",
    "tx.auditLog.create",
    "tx.document.findFirstOrThrow",
  ]);
});
