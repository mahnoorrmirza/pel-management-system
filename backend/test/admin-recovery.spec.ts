import assert from "node:assert/strict";
import { test } from "node:test";
import { hashPassword, verifyPassword } from "../src/auth/password-hasher";
import {
  AdminRecoveryService,
  normalizeRecoveryEmail,
} from "../src/recovery/admin-recovery.service";
import { PrismaService } from "../src/prisma/prisma.service";

const ORGANIZATION_SLUG = "pak-euro-links";
const CONFIRMATION_PHRASE = "RECOVER ADMIN";
const NEW_PASSWORD = "new-fictional-password";

interface TestAccount {
  id: string;
  organizationId: string;
  email: string;
  passwordHash: string;
  status: "ACTIVE" | "DEACTIVATED";
  deactivatedAt: Date | null;
}

function createHarness(
  options: {
    accounts?: TestAccount[];
    adminUserIds?: string[];
    failAudit?: boolean;
  } = {},
) {
  const organization = { id: "organization-id", slug: ORGANIZATION_SLUG };
  const accounts = options.accounts ?? [
    {
      id: "administrator-id",
      organizationId: organization.id,
      email: "old-admin@example.test",
      passwordHash: "old-test-hash",
      status: "ACTIVE" as const,
      deactivatedAt: null,
    },
  ];
  const adminUserIds = options.adminUserIds ?? ["administrator-id"];
  const sessions = [
    {
      id: "active-session-1",
      userId: "administrator-id",
      organizationId: organization.id,
      revokedAt: null as Date | null,
    },
    {
      id: "active-session-2",
      userId: "administrator-id",
      organizationId: organization.id,
      revokedAt: null as Date | null,
    },
    {
      id: "already-revoked-session",
      userId: "administrator-id",
      organizationId: organization.id,
      revokedAt: new Date("2026-01-01T00:00:00.000Z") as Date | null,
    },
    {
      id: "other-user-session",
      userId: "another-user-id",
      organizationId: organization.id,
      revokedAt: null as Date | null,
    },
  ];
  const roleAssignments = new Set(adminUserIds);
  const auditEvents: { data: Record<string, unknown> }[] = [];
  const queries: { candidateList?: unknown; duplicateLookup?: unknown } = {};
  let transactionCalls = 0;
  let roleAssignmentsAtStart = [...roleAssignments];

  const findAccount = (where: {
    organizationId?: string;
    id?: string | { not: string };
    email?: string;
  }) =>
    accounts.find(
      (account) =>
        (!where.organizationId ||
          account.organizationId === where.organizationId) &&
        (typeof where.id === "string"
          ? account.id === where.id
          : !where.id || account.id !== where.id.not) &&
        (!where.email || account.email === where.email),
    ) ?? null;

  const transaction = {
    organization: {
      findUnique: async () => organization,
    },
    user: {
      findFirst: async ({
        where,
      }: {
        where: Parameters<typeof findAccount>[0];
      }) => findAccount(where),
      update: async ({
        where,
        data,
      }: {
        where: { id_organizationId: { id: string; organizationId: string } };
        data: { email: string; passwordHash: string };
      }) => {
        const account = findAccount({
          id: where.id_organizationId.id,
          organizationId: where.id_organizationId.organizationId,
        });
        if (!account) {
          throw new Error("account not found");
        }
        account.email = data.email;
        account.passwordHash = data.passwordHash;
        return { id: account.id };
      },
    },
    userRole: {
      findFirst: async ({
        where,
      }: {
        where: { organizationId: string; userId: string };
      }) =>
        where.organizationId === organization.id &&
        roleAssignments.has(where.userId)
          ? { id: "admin-role-assignment" }
          : null,
    },
    authSession: {
      updateMany: async ({
        where,
        data,
      }: {
        where: {
          userId: string;
          organizationId: string;
          revokedAt: null;
        };
        data: { revokedAt: Date };
      }) => {
        let count = 0;
        for (const session of sessions) {
          if (
            session.userId === where.userId &&
            session.organizationId === where.organizationId &&
            session.revokedAt === null
          ) {
            session.revokedAt = data.revokedAt;
            count += 1;
          }
        }
        return { count };
      },
    },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        if (options.failAudit) {
          throw new Error("audit write failed");
        }
        auditEvents.push({ data });
        return {};
      },
    },
  };

  const prisma = {
    organization: {
      findUnique: async () => organization,
    },
    user: {
      findMany: async (query: unknown) => {
        queries.candidateList = query;
        return accounts
          .filter(
            (account) =>
              account.organizationId === organization.id &&
              roleAssignments.has(account.id),
          )
          .map(({ id, email, status }) => ({ id, email, status }));
      },
      findFirst: async (query: {
        where: Parameters<typeof findAccount>[0];
      }) => {
        queries.duplicateLookup = query;
        return findAccount(query.where);
      },
    },
    $transaction: async <T>(
      callback: (tx: typeof transaction) => Promise<T>,
    ) => {
      transactionCalls += 1;
      const accountsBefore = accounts.map((account) => ({ ...account }));
      const sessionsBefore = sessions.map((session) => ({ ...session }));
      const auditEventsLength = auditEvents.length;
      roleAssignmentsAtStart = [...roleAssignments];
      try {
        return await callback(transaction);
      } catch (error) {
        accounts.splice(0, accounts.length, ...accountsBefore);
        sessions.splice(0, sessions.length, ...sessionsBefore);
        auditEvents.splice(auditEventsLength);
        roleAssignments.clear();
        roleAssignmentsAtStart.forEach((userId) => roleAssignments.add(userId));
        throw error;
      }
    },
  } as unknown as PrismaService;

  return {
    service: new AdminRecoveryService(prisma),
    accounts,
    sessions,
    auditEvents,
    queries,
    getTransactionCalls: () => transactionCalls,
    getRoleAssignments: () => [...roleAssignments],
  };
}

test("recovery changes only the selected account credentials, revokes sessions, and audits", async () => {
  const oldPasswordHash = await hashPassword("old-fictional-password");
  const harness = createHarness({
    accounts: [
      {
        id: "administrator-id",
        organizationId: "organization-id",
        email: "old-admin@example.test",
        passwordHash: oldPasswordHash,
        status: "ACTIVE",
        deactivatedAt: null,
      },
    ],
  });

  const result = await harness.service.recover({
    organizationSlug: ORGANIZATION_SLUG,
    userId: "administrator-id",
    email: "  NEW-ADMIN@Example.Test ",
    password: NEW_PASSWORD,
    confirmationPhrase: CONFIRMATION_PHRASE,
  });

  assert.deepEqual(result, { sessionsRevoked: 2 });
  assert.equal(harness.accounts[0].id, "administrator-id");
  assert.equal(harness.accounts[0].email, "new-admin@example.test");
  assert.equal(harness.accounts[0].status, "ACTIVE");
  assert.equal(harness.accounts[0].deactivatedAt, null);
  assert.deepEqual(harness.getRoleAssignments(), ["administrator-id"]);
  assert.equal(
    await verifyPassword(harness.accounts[0].passwordHash, NEW_PASSWORD),
    true,
  );
  assert.equal(
    harness.sessions.filter(
      ({ userId, revokedAt }) =>
        userId === "administrator-id" && revokedAt !== null,
    ).length,
    3,
  );
  assert.equal(harness.sessions[3].revokedAt, null);
  assert.equal(harness.auditEvents.length, 1);
  assert.deepEqual(harness.auditEvents[0].data, {
    organizationId: "organization-id",
    actorUserId: null,
    action: "admin.account_recovered",
    entityType: "User",
    entityId: "administrator-id",
    metadata: { method: "local_cli", sessionsRevoked: 2 },
  });
  assert.equal(
    JSON.stringify(harness.auditEvents).includes(NEW_PASSWORD),
    false,
  );
  assert.equal(
    JSON.stringify(harness.auditEvents).includes(
      harness.accounts[0].passwordHash,
    ),
    false,
  );
});

test("recovery rejects duplicate email before prompting and rechecks inside the transaction", async () => {
  const oldPasswordHash = await hashPassword("old-fictional-password");
  const harness = createHarness({
    accounts: [
      {
        id: "administrator-id",
        organizationId: "organization-id",
        email: "old-admin@example.test",
        passwordHash: oldPasswordHash,
        status: "ACTIVE",
        deactivatedAt: null,
      },
      {
        id: "other-user-id",
        organizationId: "organization-id",
        email: "taken@example.test",
        passwordHash: "not-used",
        status: "ACTIVE",
        deactivatedAt: null,
      },
    ],
  });

  await assert.rejects(
    harness.service.assertEmailAvailable(
      ORGANIZATION_SLUG,
      "administrator-id",
      "TAKEN@example.test",
    ),
    /already assigned/,
  );

  await assert.rejects(
    harness.service.recover({
      organizationSlug: ORGANIZATION_SLUG,
      userId: "administrator-id",
      email: "taken@example.test",
      password: NEW_PASSWORD,
      confirmationPhrase: CONFIRMATION_PHRASE,
    }),
    /already assigned/,
  );
  assert.equal(harness.accounts[0].email, "old-admin@example.test");
  assert.equal(harness.sessions[0].revokedAt, null);
  assert.equal(harness.auditEvents.length, 0);
});

test("recovery rejects passwords outside the existing policy before a transaction", async () => {
  const harness = createHarness();

  await assert.rejects(
    harness.service.recover({
      organizationSlug: ORGANIZATION_SLUG,
      userId: "administrator-id",
      email: "new-admin@example.test",
      password: "too-short",
      confirmationPhrase: CONFIRMATION_PHRASE,
    }),
    /12 and 128 characters/,
  );
  assert.equal(harness.getTransactionCalls(), 0);
  assert.equal(harness.accounts[0].email, "old-admin@example.test");
  assert.equal(harness.sessions[0].revokedAt, null);
});

test("recovery cancellation does not hash or start a transaction", async () => {
  const harness = createHarness();

  await assert.rejects(
    harness.service.recover({
      organizationSlug: ORGANIZATION_SLUG,
      userId: "administrator-id",
      email: "new-admin@example.test",
      password: NEW_PASSWORD,
      confirmationPhrase: "CANCEL",
    }),
    /Recovery cancelled/,
  );
  assert.equal(harness.getTransactionCalls(), 0);
  assert.equal(harness.accounts[0].email, "old-admin@example.test");
  assert.equal(harness.sessions[0].revokedAt, null);
  assert.equal(harness.auditEvents.length, 0);
});

test("recovery transaction rolls back credential and session changes if audit writing fails", async () => {
  const oldPasswordHash = await hashPassword("old-fictional-password");
  const harness = createHarness({
    accounts: [
      {
        id: "administrator-id",
        organizationId: "organization-id",
        email: "old-admin@example.test",
        passwordHash: oldPasswordHash,
        status: "ACTIVE",
        deactivatedAt: null,
      },
    ],
    failAudit: true,
  });

  await assert.rejects(
    harness.service.recover({
      organizationSlug: ORGANIZATION_SLUG,
      userId: "administrator-id",
      email: "new-admin@example.test",
      password: NEW_PASSWORD,
      confirmationPhrase: CONFIRMATION_PHRASE,
    }),
    /audit write failed/,
  );

  assert.equal(harness.accounts[0].email, "old-admin@example.test");
  assert.equal(harness.accounts[0].passwordHash, oldPasswordHash);
  assert.equal(harness.sessions[0].revokedAt, null);
  assert.equal(harness.auditEvents.length, 0);
});

test("recovery email normalization matches login normalization", () => {
  assert.equal(
    normalizeRecoveryEmail("  ADMIN@Example.Test  "),
    "admin@example.test",
  );
});
