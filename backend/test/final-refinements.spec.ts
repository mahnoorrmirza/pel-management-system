import assert from "node:assert/strict";
import test from "node:test";
import {
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { AccessScopeService } from "../src/auth/access-scope.service";
import { AuthService } from "../src/auth/auth.service";
import { hashPassword } from "../src/auth/password-hasher";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import {
  SYSTEM_ROLE_DEFINITIONS,
  SYSTEM_ROLE_KEYS,
} from "../src/auth/rbac-catalog";
import { ApplicationsService } from "../src/applications/applications.service";
import { ArchiveService } from "../src/archive/archive.service";
import { DOCUMENT_ARCHIVE_MIGRATION_NOTICE } from "../src/common/prisma-schema-compat";
import { ReferenceSequenceService } from "../src/common/reference-sequence.service";
import { DocumentStorageService } from "../src/documents/document-storage.service";
import { Prisma } from "../src/generated/prisma/client";
import { LeadsService } from "../src/leads/leads.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { ReportsService } from "../src/reports/reports.service";
import { StudentsService } from "../src/students/students.service";
import { WorkspaceService } from "../src/workspace/workspace.service";

const orgId = "11111111-1111-4111-8111-111111111111";
const adminId = "22222222-2222-4222-8222-222222222222";
const empId = "66666666-6666-4666-8666-666666666666";
const studentId = "33333333-3333-4333-8333-333333333333";
const leadId = "44444444-4444-4444-8444-444444444444";

const adminActor: AuthenticatedUser = {
  id: adminId,
  organizationId: orgId,
  email: "admin@pel.test",
  firstName: "Admin",
  lastName: "User",
  phone: null,
  roles: [{ id: "role-admin", key: SYSTEM_ROLE_KEYS.ADMIN, name: "Administrator" }],
  permissions: SYSTEM_ROLE_DEFINITIONS.find((r) => r.key === SYSTEM_ROLE_KEYS.ADMIN)!
    .permissionKeys.slice(),
  sessionId: "55555555-5555-4555-8555-555555555555",
};

function makeMissingDocArchiveError(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError(
    "The column `Document.archivedAt` does not exist in the current database.",
    {
      code: "P2022",
      clientVersion: "7.10.1",
      meta: { column: "Document.archivedAt" },
    },
  );
}

const baseStudentDto = {
  fullName: "Ayesha Khan",
  email: "ayesha@example.test",
  phone: "+923001234567",
  dateOfBirth: "2002-05-14",
  city: "Lahore",
  educationLevel: "Bachelor",
  previousQualification: "BSc Computer Science",
  academicScore: "3.6 GPA",
  intendedDestination: "United Kingdom",
  intendedDegree: "Masters",
  preferredSubject: "Data Science",
};

test("StudentsService.create supports manual reference, rejects duplicates, and auto-generates when blank", async () => {
  let seqCalls = 0;
  const createdRefs: string[] = [];
  let existingRefId: string | null = null;

  const prisma = {
    customFieldDefinition: { findMany: async () => [] },
    student: {
      findFirst: async () => (existingRefId ? { id: existingRefId } : null),
      create: async ({ data }: { data: { reference: string } }) => {
        createdRefs.push(data.reference);
        return { id: studentId };
      },
      findFirstOrThrow: async () => ({
        id: studentId,
        reference: createdRefs[createdRefs.length - 1],
        status: "NEW_ENQUIRY",
      }),
    },
    auditLog: { create: async () => ({}) },
    $transaction: async <T>(arg: (tx: unknown) => Promise<T>) => arg(prisma),
  } as unknown as PrismaService;

  const service = new StudentsService(
    prisma,
    new AccessScopeService(prisma),
    {
      next: async () => {
        seqCalls += 1;
        return `PEL-2026-000${seqCalls}`;
      },
    } as unknown as ReferenceSequenceService,
  );

  // Manual reference
  const manual = await service.create(adminActor, {
    ...baseStudentDto,
    reference: "PEL-CUSTOM-42",
  });
  assert.equal(manual.reference, "PEL-CUSTOM-42");
  assert.equal(seqCalls, 0);

  // Blank reference falls back to automatic sequence
  const auto = await service.create(adminActor, {
    ...baseStudentDto,
    reference: "   ",
  });
  assert.equal(auto.reference, "PEL-2026-0001");
  assert.equal(seqCalls, 1);

  // Duplicate manual reference throws ConflictException
  existingRefId = "other-student";
  await assert.rejects(
    () =>
      service.create(adminActor, {
        ...baseStudentDto,
        reference: "PEL-CUSTOM-42",
      }),
    ConflictException,
  );
});

test("StudentsService.create enforces required custom fields and validates NUMBER/SELECT/MULTI_SELECT", async () => {
  const prisma = {
    customFieldDefinition: {
      findMany: async () => [
        { key: "ielts_score", label: "IELTS Score", fieldType: "NUMBER", options: null, required: true },
        { key: "intake", label: "Intake", fieldType: "SELECT", options: ["Fall", "Spring"], required: false },
        { key: "countries", label: "Countries", fieldType: "MULTI_SELECT", options: ["UK", "Canada"], required: false },
      ],
    },
    student: {
      findFirst: async () => null,
      create: async () => ({ id: studentId }),
      findFirstOrThrow: async () => ({ id: studentId, reference: "PEL-2026-0001", status: "NEW_ENQUIRY" }),
    },
    auditLog: { create: async () => ({}) },
    $transaction: async <T>(arg: (tx: unknown) => Promise<T>) => arg(prisma),
  } as unknown as PrismaService;

  const service = new StudentsService(
    prisma,
    new AccessScopeService(prisma),
    { next: async () => "PEL-2026-0001" } as unknown as ReferenceSequenceService,
  );

  await assert.rejects(
    () => service.create(adminActor, { ...baseStudentDto, customFields: {} }),
    /IELTS Score is required/i,
  );
  await assert.rejects(
    () => service.create(adminActor, { ...baseStudentDto, customFields: { ielts_score: "abc" } }),
    /valid number/i,
  );
  await assert.rejects(
    () =>
      service.create(adminActor, {
        ...baseStudentDto,
        customFields: { ielts_score: 7.5, intake: "Winter" },
      }),
    /configured options/i,
  );
  await assert.rejects(
    () =>
      service.create(adminActor, {
        ...baseStudentDto,
        customFields: { ielts_score: 7.5, countries: ["UK", "Mars"] },
      }),
    /not configured/i,
  );

  const ok = await service.create(adminActor, {
    ...baseStudentDto,
    customFields: { ielts_score: "7.5", intake: "Fall", countries: ["UK", "UK"] },
  });
  assert.equal(ok.id, studentId);
});

test("StudentsService.findOne aggregates journey audit logs across linked enquiry, apps, docs, tasks, and follow-ups and falls back on missing Document.archivedAt", async () => {
  let studentFindCalls = 0;
  let capturedAuditWhere: Record<string, unknown> | undefined;

  const prisma = {
    student: {
      findFirst: async () => {
        studentFindCalls += 1;
        if (studentFindCalls === 1) {
          throw makeMissingDocArchiveError();
        }
        return {
          id: studentId,
          reference: "PEL-2026-0001",
          status: "IN_PROGRESS",
          sourceLeadId: leadId,
          applications: [
            { id: "app-1", reference: "APP-1" },
            { id: "app-2", reference: "APP-2" },
          ],
          documents: [{ id: "doc-1" }],
          tasks: [{ id: "task-1" }],
        };
      },
    },
    application: {
      findMany: async () => [{ id: "app-1" }, { id: "app-2" }, { id: "app-archived" }],
    },
    document: {
      findMany: async () => [{ id: "doc-1" }, { id: "doc-archived" }],
    },
    task: {
      findMany: async () => [{ id: "task-1" }, { id: "task-from-app" }],
    },
    followUp: {
      findMany: async () => [{ id: "fu-1" }],
    },
    auditLog: {
      findMany: async ({ where }: { where: Record<string, unknown> }) => {
        capturedAuditWhere = where;
        return [];
      },
    },
  } as unknown as PrismaService;

  const service = new StudentsService(
    prisma,
    new AccessScopeService(prisma),
    { next: async () => "PEL-2026-0001" } as unknown as ReferenceSequenceService,
  );

  const detail = await service.findOne(adminActor, studentId);
  assert.equal(studentFindCalls, 2);
  assert.equal(detail.applications.length, 2);
  assert.deepEqual(capturedAuditWhere, {
    organizationId: orgId,
    OR: [
      { entityType: "Student", entityId: studentId },
      { entityType: "Lead", entityId: leadId },
      { entityType: "Application", entityId: { in: ["app-1", "app-2", "app-archived"] } },
      { entityType: "Document", entityId: { in: ["doc-1", "doc-archived"] } },
      { entityType: "Task", entityId: { in: ["task-1", "task-from-app"] } },
      { entityType: "FollowUp", entityId: { in: ["fu-1"] } },
    ],
  });
});

test("ApplicationsService creates multiple applications for one student and editing preserves student link", async () => {
  let seq = 0;
  const createdRecords: Array<{ id: string; reference: string; studentId: string; status: string }> = [];
  let updatedData: Record<string, unknown> | undefined;

  const prisma = {
    student: {
      findFirst: async () => ({ id: studentId, assignedEmployeeId: empId }),
    },
    user: { findFirst: async () => ({ id: empId }) },
    application: {
      create: async ({ data }: { data: { reference: string; studentId: string; status: string } }) => {
        const row = {
          id: `app-${createdRecords.length + 1}`,
          reference: data.reference,
          studentId: data.studentId,
          status: data.status,
        };
        createdRecords.push(row);
        return row;
      },
      findFirst: async () => ({
        id: "app-1",
        reference: "APP-2026-0001",
        studentId,
        status: "Draft",
        assignedEmployeeId: empId,
      }),
      findFirstOrThrow: async ({ where }: { where: { id: string } }) =>
        createdRecords.find((r) => r.id === where.id) ?? createdRecords[0],
      update: async ({ data }: { data: Record<string, unknown> }) => {
        updatedData = data;
        return { id: "app-1" };
      },
    },
    applicationStatusHistory: { create: async () => ({}) },
    auditLog: { create: async () => ({}) },
    $transaction: async <T>(arg: (tx: unknown) => Promise<T>) => arg(prisma),
  } as unknown as PrismaService;

  const service = new ApplicationsService(
    prisma,
    new AccessScopeService(prisma),
    { next: async () => `APP-2026-000${++seq}` } as unknown as ReferenceSequenceService,
  );

  const first = await service.create(adminActor, {
    studentId,
    country: "United Kingdom",
    university: "University of Leeds",
    program: "MSc CS",
    intake: "September 2027",
  });
  const second = await service.create(adminActor, {
    studentId,
    country: "Canada",
    university: "University of Toronto",
    program: "MEng AI",
    intake: "January 2028",
  });
  await service.update(adminActor, first.id, { status: "Submitted" });

  assert.equal(createdRecords.length, 2);
  assert.equal(first.studentId, studentId);
  assert.equal(second.studentId, studentId);
  assert.equal("studentId" in (updatedData ?? {}), false);
  assert.equal(updatedData?.status, "Submitted");
});

test("WorkspaceService.clearRecentViews deletes strictly scoped to current user and organization", async () => {
  let capturedWhere: Record<string, unknown> | undefined;
  const prisma = {
    recentRecordView: {
      deleteMany: async ({ where }: { where: Record<string, unknown> }) => {
        capturedWhere = where;
        return { count: 3 };
      },
    },
  } as unknown as PrismaService;

  const service = new WorkspaceService(prisma, new AccessScopeService(prisma));
  const res = await service.clearRecentViews(adminActor);
  assert.deepEqual(res, { cleared: true, count: 3 });
  assert.deepEqual(capturedWhere, {
    organizationId: orgId,
    userId: adminId,
  });
});

test("AuthService.changePassword throws BadRequestException (400) for incorrect current password", async () => {
  const realHash = await hashPassword("CorrectCurrentPass!2026");
  const prisma = {
    user: {
      findFirst: async () => ({ id: adminId, passwordHash: realHash }),
    },
  } as unknown as PrismaService;

  const authService = new AuthService(
    prisma,
    {} as unknown as JwtService,
    {} as unknown as ConfigService,
  );

  await assert.rejects(
    () =>
      authService.changePassword(adminActor, {
        currentPassword: "WrongPassword!2026",
        newPassword: "NewStrongPassword!2026",
      }),
    (error: unknown) => {
      assert.ok(error instanceof BadRequestException);
      assert.equal(error.getStatus(), 400);
      assert.match(error.message, /Current password is incorrect/);
      return true;
    },
  );
});

test("ReportsService.getSummary and ArchiveService.listArchived handle missing Document.archivedAt gracefully", async () => {
  let docGroupCalls = 0;
  let capturedFallbackDocWhere: Record<string, unknown> | undefined;

  const reportsPrisma = {
    student: {
      count: async () => 1,
      groupBy: async () => [],
    },
    lead: {
      count: async () => 0,
      groupBy: async () => [],
    },
    application: {
      count: async () => 0,
      groupBy: async () => [],
    },
    document: {
      groupBy: async ({ where }: { where: Record<string, unknown> }) => {
        docGroupCalls += 1;
        if (docGroupCalls === 1) {
          throw makeMissingDocArchiveError();
        }
        capturedFallbackDocWhere = where;
        return [{ status: "Verified", _count: { _all: 3 } }];
      },
    },
    task: {
      count: async () => 0,
      groupBy: async () => [],
    },
    user: { findMany: async () => [] },
  } as unknown as PrismaService;

  const reportsService = new ReportsService(
    reportsPrisma,
    new AccessScopeService(reportsPrisma),
  );
  const summary = await reportsService.getSummary(adminActor);
  assert.equal(docGroupCalls, 2);
  assert.equal("archivedAt" in (capturedFallbackDocWhere ?? {}), false);
  assert.deepEqual(
    (capturedFallbackDocWhere?.student as { archivedAt: unknown })?.archivedAt,
    null,
  );
  assert.deepEqual(summary.documentsByStatus, [{ label: "Verified", count: 3 }]);

  const archivePrisma = {
    student: { count: async () => 0, findMany: async () => [] },
    lead: { count: async () => 0, findMany: async () => [] },
    application: { count: async () => 0, findMany: async () => [] },
    task: { count: async () => 0, findMany: async () => [] },
    document: {
      count: async () => {
        throw makeMissingDocArchiveError();
      },
      findMany: async () => {
        throw makeMissingDocArchiveError();
      },
    },
    user: { findMany: async () => [] },
  } as unknown as PrismaService;

  const archiveService = new ArchiveService(
    archivePrisma,
    new AccessScopeService(archivePrisma),
    {} as unknown as DocumentStorageService,
  );
  const trashed = await archiveService.listArchived(adminActor);
  assert.equal(trashed.documentMigrationPending, true);
  assert.equal(trashed.notice, DOCUMENT_ARCHIVE_MIGRATION_NOTICE);
  assert.deepEqual(trashed.data, []);
});

test("LeadsService handles duplicate matching, bulk updates skipping converted leads, and full student conversion linking", async () => {
  let taskUpdateWhere: Record<string, unknown> | undefined;
  let taskUpdateData: Record<string, unknown> | undefined;
  let followUpUpdateWhere: Record<string, unknown> | undefined;
  let followUpUpdateData: Record<string, unknown> | undefined;
  let bulkUpdatedIds: string[] = [];

  const prisma = {
    lead: {
      findMany: async ({ where }: { where: Record<string, unknown> }) => {
        if ("id" in where) {
          return [
            { id: "lead-open", reference: "LD-1", convertedStudentId: null, assignedEmployeeId: null },
            { id: "lead-conv", reference: "LD-2", convertedStudentId: "stu-existing", assignedEmployeeId: null },
          ];
        }
        return [
          {
            id: "lead-match",
            reference: "LD-9",
            fullName: "Zain Ali",
            email: "ZAIN@PEL.TEST",
            phone: "0300-5551234",
            status: "New",
          },
          {
            id: "lead-miss",
            reference: "LD-10",
            fullName: "Other",
            email: "other@pel.test",
            phone: "+923009998888",
            status: "New",
          },
        ];
      },
      updateMany: async ({ where }: { where: { id: { in: string[] } } }) => {
        bulkUpdatedIds = where.id.in;
        return { count: where.id.in.length };
      },
      findFirst: async () => ({ id: leadId }),
      findFirstOrThrow: async () => ({
        id: leadId,
        reference: "LD-2026-0001",
        fullName: "Zain Ali",
        email: "zain@pel.test",
        phone: "+923005551234",
        city: "Lahore",
        currentEducation: "BSc",
        academicScore: "3.5",
        intendedDestination: "United Kingdom",
        intendedDegree: "Masters",
        preferredSubject: "CS",
        assignedEmployeeId: empId,
        notes: null,
      }),
      update: async () => ({}),
    },
    student: {
      findMany: async () => [
        {
          id: "stu-match",
          reference: "PEL-2026-0009",
          fullName: "Zain Ali",
          email: "different@pel.test",
          phone: "+92 300 555 1234",
          status: "IN_PROGRESS",
        },
      ],
      create: async () => ({
        id: studentId,
        reference: "PEL-2026-0001",
        fullName: "Zain Ali",
      }),
    },
    user: { findFirst: async () => ({ id: empId }) },
    task: {
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        taskUpdateWhere = where;
        taskUpdateData = data;
        return { count: 2 };
      },
    },
    followUp: {
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        followUpUpdateWhere = where;
        followUpUpdateData = data;
        return { count: 1 };
      },
    },
    auditLog: { create: async () => ({}) },
    $queryRaw: async () => [{ id: leadId, convertedStudentId: null }],
    $transaction: async <T>(arg: (tx: unknown) => Promise<T>) => arg(prisma),
  } as unknown as PrismaService;

  const service = new LeadsService(
    prisma,
    new AccessScopeService(prisma),
    { next: async () => "PEL-2026-0001" } as unknown as ReferenceSequenceService,
  );

  // Duplicate detection normalizes email casing and phone digits (last 7 digits)
  const dups = await service.findDuplicates(adminActor, {
    email: "zain@pel.test",
    phone: "+923005551234",
  });
  assert.deepEqual(dups.leads.map((l) => l.id), ["lead-match"]);
  assert.deepEqual(dups.students.map((s) => s.id), ["stu-match"]);

  // Bulk update skips converted leads
  const bulk = await service.bulkUpdate(adminActor, {
    leadIds: ["lead-open", "lead-conv"],
    status: "Interested",
  });
  assert.deepEqual(bulk, { updatedCount: 1, skippedCount: 1 });
  assert.deepEqual(bulkUpdatedIds, ["lead-open"]);

  // Conversion links all tasks and follow-ups tied to the enquiry
  await service.convertToStudent(adminActor, leadId, {
    dateOfBirth: "2001-01-15",
  });
  assert.deepEqual(taskUpdateWhere, {
    organizationId: orgId,
    leadId,
    studentId: null,
  });
  assert.deepEqual(taskUpdateData, { studentId });
  assert.deepEqual(followUpUpdateWhere, {
    organizationId: orgId,
    leadId,
    studentId: null,
  });
  assert.deepEqual(followUpUpdateData, { studentId });
});
