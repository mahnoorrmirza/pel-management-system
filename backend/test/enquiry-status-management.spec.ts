import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException } from "@nestjs/common";
import { AccessScopeService } from "../src/auth/access-scope.service";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import {
  SYSTEM_ROLE_DEFINITIONS,
  SYSTEM_ROLE_KEYS,
} from "../src/auth/rbac-catalog";
import { ReferenceSequenceService } from "../src/common/reference-sequence.service";
import { DashboardService } from "../src/dashboard/dashboard.service";
import { DEFAULT_LEAD_STATUSES, LeadsService } from "../src/leads/leads.service";

const orgId = "11111111-1111-4111-8111-111111111111";
const adminId = "22222222-2222-4222-8222-222222222222";
const leadId = "33333333-3333-4333-8333-333333333333";
const studentId = "44444444-4444-4444-8444-444444444444";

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

function makeStatefulLeadHarness(initialStatus = "New") {
  const lead = {
    id: leadId,
    organizationId: orgId,
    reference: "ENQ-2026-0001",
    fullName: "Sara Ahmed",
    phone: "+923001234567",
    email: "sara@pel.test",
    city: "Lahore",
    intendedDestination: "United Kingdom",
    intendedDegree: "Masters",
    preferredSubject: "Data Science",
    currentEducation: "BSc CS",
    academicScore: "3.6",
    englishProficiency: "IELTS 7.0",
    source: "Website",
    status: initialStatus,
    assignedEmployeeId: adminId,
    createdByUserId: adminId,
    followUpDate: null as Date | null,
    followUpTaskId: null as string | null,
    notes: "Initial note",
    convertedStudentId: null as string | null,
    convertedAt: null as Date | null,
    convertedByUserId: null as string | null,
  };
  const audits: Array<{ action: string; metadata: Record<string, unknown> }> = [];
  const listWheres: Array<Record<string, unknown>> = [];

  const prisma = {
    systemOption: {
      findMany: async () =>
        DEFAULT_LEAD_STATUSES.map((value) => ({ value })),
    },
    lead: {
      findFirst: async () => ({ ...lead }),
      findFirstOrThrow: async () => ({ ...lead, contactHistory: [] }),
      findMany: async ({ where }: { where: Record<string, unknown> }) => {
        listWheres.push(where);
        return [{ ...lead }];
      },
      count: async () => 1,
      groupBy: async () => [
        { status: "New", _count: { _all: 2 } },
        { status: "Contacted", _count: { _all: 3 } },
        { status: "Follow-up Needed", _count: { _all: 4 } },
        { status: "Interested", _count: { _all: 1 } },
        { status: "Qualified", _count: { _all: 1 } },
        { status: "Converted", _count: { _all: 2 } },
        { status: "Lost", _count: { _all: 1 } },
      ],
      update: async ({ data }: { data: Record<string, unknown> }) => {
        Object.assign(lead, data);
        return { ...lead };
      },
    },
    leadContact: { create: async () => ({}) },
    followUp: { create: async () => ({}), updateMany: async () => ({ count: 0 }) },
    task: { updateMany: async () => ({ count: 0 }) },
    student: {
      create: async () => ({
        id: studentId,
        reference: "PEL-2026-0001",
        fullName: lead.fullName,
      }),
    },
    auditLog: {
      create: async ({ data }: { data: { action: string; metadata: Record<string, unknown> } }) => {
        audits.push(data);
        return {};
      },
    },
    $queryRaw: async () => [{ id: lead.id, convertedStudentId: lead.convertedStudentId }],
    $transaction: async <T>(arg: unknown) => {
      if (typeof arg === "function") return arg(prisma);
      return Promise.all(arg as Promise<unknown>[]);
    },
  };

  const service = new LeadsService(
    prisma as never,
    new AccessScopeService(prisma as never),
    { next: async () => "PEL-2026-0001" } as unknown as ReferenceSequenceService,
  );

  return { lead, audits, listWheres, service };
}

test("Enquiry status transitions persist cleanly with distinct audit logs", async () => {
  const { lead, audits, service } = makeStatefulLeadHarness("New");

  // New -> Contacted
  const afterContacted = await service.update(adminActor, leadId, { status: "Contacted" });
  assert.equal(afterContacted.status, "Contacted");
  assert.equal(lead.status, "Contacted");

  // Contacted -> Follow-up Needed
  const afterFollowUp = await service.update(adminActor, leadId, { status: "Follow-up Needed" });
  assert.equal(afterFollowUp.status, "Follow-up Needed");

  // Editing unrelated field must NOT change status
  const afterNoteEdit = await service.update(adminActor, leadId, { notes: "Updated note only" });
  assert.equal(afterNoteEdit.status, "Follow-up Needed");
  assert.equal(lead.notes, "Updated note only");

  // Follow-up Needed -> Interested
  await service.addFollowUp(adminActor, leadId, {
    note: "Student expressed strong interest",
    status: "Interested",
  });
  assert.equal(lead.status, "Interested");

  // Logging a follow-up without status leaves status unchanged
  await service.addFollowUp(adminActor, leadId, {
    note: "Quick confirmation call",
  });
  assert.equal(lead.status, "Interested");

  // Interested -> Qualified
  await service.update(adminActor, leadId, { status: "Qualified" });
  assert.equal(lead.status, "Qualified");

  // Qualified -> Converted via Convert action
  const converted = await service.convertToStudent(adminActor, leadId, {
    dateOfBirth: "2001-05-10",
  });
  assert.equal(converted.lead.status, "Converted");
  assert.equal(lead.convertedStudentId, studentId);

  // Converted enquiry cannot be moved back to another status
  await assert.rejects(
    () => service.update(adminActor, leadId, { status: "Lost" }),
    BadRequestException,
  );

  // Check exact audit trail
  const statusEvents = audits
    .filter((entry) => entry.action === "lead.status_changed")
    .map((entry) => `${entry.metadata.previousStatus}->${entry.metadata.newStatus}`);
  assert.deepEqual(statusEvents, [
    "New->Contacted",
    "Contacted->Follow-up Needed",
    "Follow-up Needed->Interested",
    "Interested->Qualified",
  ]);
  const convEvent = audits.find((entry) => entry.action === "lead.converted");
  assert.equal(convEvent?.metadata.previousStatus, "Qualified");
  assert.equal(convEvent?.metadata.newStatus, "Converted");
});

test("Enquiry status validation blocks unknown values and direct Converted bypass, and supports Lost", async () => {
  const { lead, service } = makeStatefulLeadHarness("Contacted");

  await assert.rejects(
    () => service.update(adminActor, leadId, { status: "NonExistentStatus" }),
    BadRequestException,
  );

  await assert.rejects(
    () => service.update(adminActor, leadId, { status: "Converted" }),
    BadRequestException,
  );

  await assert.rejects(
    () => service.addFollowUp(adminActor, leadId, { note: "Trying manual convert", status: "Converted" }),
    BadRequestException,
  );

  // Any open status -> Lost
  await service.update(adminActor, leadId, { status: "Lost" });
  assert.equal(lead.status, "Lost");
});

test("getSummary and pipeline filters keep Contacted, Follow-up Needed, and Interested strictly separate", async () => {
  const { listWheres, service } = makeStatefulLeadHarness("New");

  const summary = await service.getSummary(adminActor);
  assert.equal(summary.total, 14);
  assert.equal(summary.uncontacted, 2);
  assert.equal(summary.contacted, 3);
  assert.equal(summary.followUpNeeded, 4);
  assert.equal(summary.interested, 1);
  assert.equal(summary.qualified, 1);
  assert.equal(summary.closed, 3);
  assert.deepEqual(summary.statusCounts, {
    New: 2,
    Contacted: 3,
    "Follow-up Needed": 4,
    Interested: 1,
    Qualified: 1,
    Converted: 2,
    Lost: 1,
  });

  await service.list(adminActor, { pipeline: "uncontacted" });
  await service.list(adminActor, { pipeline: "contacted" });
  await service.list(adminActor, { pipeline: "followUpNeeded" });
  await service.list(adminActor, { pipeline: "interested" });

  assert.deepEqual((listWheres[0].AND as unknown[])[2], { status: "New" });
  assert.deepEqual((listWheres[1].AND as unknown[])[2], { status: "Contacted" });
  assert.deepEqual((listWheres[2].AND as unknown[])[2], { status: "Follow-up Needed" });
  assert.deepEqual((listWheres[3].AND as unknown[])[2], { status: "Interested" });
});

test("Dashboard New Enquiries metric counts only status New and formats lead.status_changed activity", async () => {
  let capturedLeadWhere: Record<string, unknown> | undefined;
  const prisma = {
    student: { groupBy: async () => [] },
    lead: {
      count: async ({ where }: { where: Record<string, unknown> }) => {
        capturedLeadWhere = where;
        return 2;
      },
      findMany: async () => [],
    },
    application: { groupBy: async () => [], findMany: async () => [], count: async () => 0 },
    applicationDeadline: { findMany: async () => [] },
    task: { findMany: async () => [], count: async () => 0 },
    auditLog: {
      findMany: async () => [
        {
          id: "audit-1",
          action: "lead.status_changed",
          entityType: "Lead",
          entityId: leadId,
          metadata: {
            reference: "ENQ-2026-0001",
            previousStatus: "New",
            newStatus: "Contacted",
          },
          createdAt: new Date("2026-12-29T00:00:00.000Z"),
          actor: { firstName: "Admin", lastName: "User" },
        },
      ],
    },
  };

  const dashboard = new DashboardService(prisma as never, new AccessScopeService(prisma as never));
  const summary = await dashboard.getSummary(adminActor);

  assert.equal(capturedLeadWhere?.status, "New");
  assert.deepEqual(summary.metrics.newEnquiries, { status: "available", value: 2 });
  assert.equal(summary.recentActivity.status, "available");
  assert.equal(summary.recentActivity.activities[0].action, "changed enquiry status (New → Contacted)");
});
