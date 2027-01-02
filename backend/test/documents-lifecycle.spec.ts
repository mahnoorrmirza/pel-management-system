import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import test from "node:test";
import {
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma } from "../src/generated/prisma/client";
import { AccessScopeService } from "../src/auth/access-scope.service";
import { AuthenticatedUser } from "../src/auth/interfaces/authenticated-user.interface";
import {
  SYSTEM_ROLE_DEFINITIONS,
  SYSTEM_ROLE_KEYS,
} from "../src/auth/rbac-catalog";
import { ArchiveService } from "../src/archive/archive.service";
import { DOCUMENT_ARCHIVE_MIGRATION_ID } from "../src/common/prisma-schema-compat";
import { DocumentsController } from "../src/documents/documents.controller";
import { DocumentsService } from "../src/documents/documents.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { DocumentStorageService } from "../src/storage/document-storage.service";

const orgId = "11111111-1111-4111-8111-111111111111";
const stuAyeshaId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const stuOtherId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const adminActor: AuthenticatedUser = {
  id: "22222222-2222-4222-8222-222222222222",
  organizationId: orgId,
  email: "admin@pel.test",
  firstName: "Admin",
  lastName: "User",
  phone: null,
  roles: [{ id: "r-admin", key: SYSTEM_ROLE_KEYS.ADMIN, name: "Administrator" }],
  permissions: SYSTEM_ROLE_DEFINITIONS.find((r) => r.key === SYSTEM_ROLE_KEYS.ADMIN)!
    .permissionKeys.slice(),
  sessionId: "s-admin",
};

const empOwnerActor: AuthenticatedUser = {
  id: "33333333-3333-4333-8333-333333333333",
  organizationId: orgId,
  email: "owner@pel.test",
  firstName: "Owner",
  lastName: "Employee",
  phone: null,
  roles: [{ id: "r-emp", key: SYSTEM_ROLE_KEYS.EMPLOYEE, name: "Employee" }],
  permissions: [
    "students.view",
    "students.view.assigned",
    "students.update.assigned",
    "documents.view",
    "documents.upload",
    "documents.delete",
  ],
  sessionId: "s-emp1",
};

const empOtherActor: AuthenticatedUser = {
  id: "44444444-4444-4444-8444-444444444444",
  organizationId: orgId,
  email: "other@pel.test",
  firstName: "Other",
  lastName: "Employee",
  phone: null,
  roles: [{ id: "r-emp", key: SYSTEM_ROLE_KEYS.EMPLOYEE, name: "Employee" }],
  permissions: [
    "students.view",
    "students.view.assigned",
    "students.update.assigned",
    "documents.view",
    "documents.upload",
    "documents.delete",
  ],
  sessionId: "s-emp2",
};

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const VALID_PDF = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n");
const VALID_TXT = Buffer.from("Student document notes.\n");

interface DocRow {
  id: string;
  organizationId: string;
  studentId: string;
  applicationId: string | null;
  category: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  storageProvider: string;
  storageKey: string;
  status: string;
  description: string | null;
  uploadedByUserId: string | null;
  archivedAt: Date | null;
  archivedByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function createMissingArchiveColumnError() {
  return new Prisma.PrismaClientKnownRequestError(
    "The column `Document.archivedAt` does not exist in the current database.",
    { code: "P2022", clientVersion: "7.10.1", meta: { column: "Document.archivedAt" } },
  );
}

function createHarness(tempRoot: string) {
  let missingDocArchiveColumn = false;
  let seq = 0;

  const students = [
    {
      id: stuAyeshaId,
      organizationId: orgId,
      reference: "PEL-2026-0007",
      fullName: "Ayesha",
      assignedEmployeeId: empOwnerActor.id,
      archivedAt: null as Date | null,
    },
    {
      id: stuOtherId,
      organizationId: orgId,
      reference: "PEL-2026-0008",
      fullName: "Other Student",
      assignedEmployeeId: empOtherActor.id,
      archivedAt: null as Date | null,
    },
  ];
  const docs: DocRow[] = [];
  const auditLogs: Array<{ action: string; entityId: string }> = [];

  const matchesStudent = (
    stu: (typeof students)[number],
    where: Record<string, unknown> | undefined,
  ): boolean => {
    if (!where) return true;
    if ("archivedAt" in where && where.archivedAt === null && stu.archivedAt !== null) return false;
    if ("id" in where && stu.id !== where.id) return false;
    if ("organizationId" in where && stu.organizationId !== where.organizationId) return false;
    if ("assignedEmployeeId" in where && stu.assignedEmployeeId !== where.assignedEmployeeId) return false;
    if (Array.isArray(where.AND)) {
      return (where.AND as Record<string, unknown>[]).every((c) => matchesStudent(stu, c));
    }
    return true;
  };

  const matchesDoc = (row: DocRow, where: Record<string, unknown>): boolean => {
    if (missingDocArchiveColumn && ("archivedAt" in where || "archivedByUserId" in where)) {
      throw createMissingArchiveColumnError();
    }
    if ("id" in where && row.id !== where.id) return false;
    if ("organizationId" in where && row.organizationId !== where.organizationId) return false;
    if ("studentId" in where && row.studentId !== where.studentId) return false;
    if ("archivedAt" in where) {
      const cond = where.archivedAt;
      if (cond === null && row.archivedAt !== null) return false;
      if (
        typeof cond === "object" &&
        cond !== null &&
        "not" in cond &&
        (cond as { not: unknown }).not === null &&
        row.archivedAt === null
      ) {
        return false;
      }
    }
    if ("student" in where && where.student) {
      const stu = students.find((s) => s.id === row.studentId);
      if (!stu || !matchesStudent(stu, where.student as Record<string, unknown>)) return false;
    }
    if (Array.isArray(where.AND)) {
      return (where.AND as Record<string, unknown>[]).every((c) => matchesDoc(row, c));
    }
    return true;
  };

  const hydrateDoc = (row: DocRow) => {
    const stu = students.find((s) => s.id === row.studentId)!;
    return {
      ...row,
      student: { id: stu.id, reference: stu.reference, fullName: stu.fullName, archivedAt: stu.archivedAt },
      application: null,
      uploadedBy: null,
      statusHistory: [],
      reviewNotes: [],
    };
  };

  const prisma = {
    user: { findMany: async () => [] },
    student: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) =>
        students.find((s) => matchesStudent(s, where)) ?? null,
    },
    document: {
      count: async ({ where }: { where: Record<string, unknown> }) =>
        docs.filter((d) => matchesDoc(d, where)).length,
      findMany: async ({ where }: { where: Record<string, unknown> }) =>
        docs.filter((d) => matchesDoc(d, where)).map(hydrateDoc),
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        const found = docs.find((d) => matchesDoc(d, where));
        return found ? hydrateDoc(found) : null;
      },
      findFirstOrThrow: async ({ where }: { where: Record<string, unknown> }) => {
        const found = docs.find((d) => matchesDoc(d, where));
        if (!found) throw new Error("Not found");
        return hydrateDoc(found);
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        seq += 1;
        const id = `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`;
        const row: DocRow = {
          id,
          organizationId: data.organizationId as string,
          studentId: data.studentId as string,
          applicationId: (data.applicationId as string | null) ?? null,
          category: data.category as string,
          originalName: data.originalName as string,
          mimeType: data.mimeType as string,
          sizeBytes: data.sizeBytes as number,
          sha256: data.sha256 as string,
          storageProvider: data.storageProvider as string,
          storageKey: data.storageKey as string,
          status: data.status as string,
          description: (data.description as string | null) ?? null,
          uploadedByUserId: (data.uploadedByUserId as string | null) ?? null,
          archivedAt: null,
          archivedByUserId: null,
          createdAt: new Date("2026-12-29T00:00:00.000Z"),
          updatedAt: new Date("2026-12-29T00:00:00.000Z"),
        };
        docs.push(row);
        return { id };
      },
      update: async ({
        where,
        data,
      }: {
        where: { id_organizationId: { id: string; organizationId: string } };
        data: Record<string, unknown>;
      }) => {
        if (missingDocArchiveColumn && ("archivedAt" in data || "archivedByUserId" in data)) {
          throw createMissingArchiveColumnError();
        }
        const row = docs.find(
          (d) =>
            d.id === where.id_organizationId.id &&
            d.organizationId === where.id_organizationId.organizationId,
        );
        if (!row) throw new Error("Not found");
        Object.assign(row, data);
        return hydrateDoc(row);
      },
      delete: async ({
        where,
      }: {
        where: { id_organizationId: { id: string; organizationId: string } };
      }) => {
        const idx = docs.findIndex(
          (d) =>
            d.id === where.id_organizationId.id &&
            d.organizationId === where.id_organizationId.organizationId,
        );
        if (idx >= 0) docs.splice(idx, 1);
      },
    },
    documentStatusHistory: { create: async () => ({}) },
    documentReviewNote: { create: async () => ({}) },
    userFavorite: { deleteMany: async () => ({ count: 0 }) },
    recentRecordView: { deleteMany: async () => ({ count: 0 }) },
    auditLog: {
      create: async ({ data }: { data: { action: string; entityId: string } }) => {
        auditLogs.push(data);
        return {};
      },
    },
    $transaction: async (arg: unknown) => {
      if (typeof arg === "function") {
        return (arg as (tx: unknown) => Promise<unknown>)(prisma);
      }
      return Promise.all(arg as Promise<unknown>[]);
    },
  } as unknown as PrismaService;

  const config = {
    get: (key: string) => (key === "UPLOAD_DIR" ? tempRoot : undefined),
  } as unknown as ConfigService;
  const storage = new DocumentStorageService(config);
  const scope = new AccessScopeService(prisma);
  const documents = new DocumentsService(prisma, scope, storage);
  const controller = new DocumentsController(documents);
  const archive = new ArchiveService(prisma, scope, storage);

  return {
    docs,
    auditLogs,
    documents,
    controller,
    archive,
    setMissingDocArchiveColumn: (flag: boolean) => {
      missingDocArchiveColumn = flag;
    },
  };
}

async function readStreamToBuffer(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function makeMockResponse() {
  const headers: Record<string, string> = {};
  const chunks: Buffer[] = [];
  let finished!: Promise<Buffer>;
  let resolveFinished!: (buf: Buffer) => void;
  finished = new Promise((resolve) => {
    resolveFinished = resolve;
  });
  const res = {
    headersSent: false,
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
    status() {
      return res;
    },
    json() {
      resolveFinished(Buffer.alloc(0));
      return res;
    },
    write(chunk: Buffer | string) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return true;
    },
    end(chunk?: Buffer | string) {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      resolveFinished(Buffer.concat(chunks));
    },
    on() {
      return res;
    },
    once() {
      return res;
    },
    emit() {
      return false;
    },
    destroy() {
      resolveFinished(Buffer.concat(chunks));
    },
  };
  return { res, headers, finished };
}

test("full document lifecycle: upload PNG/PDF/TXT, preview inline, download attachment, Trash, restore, permanent delete, and scope isolation", async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "pel-docs-lifecycle-"));
  try {
    const h = createHarness(tempRoot);

    // 1. Upload PNG & PDF for Ayesha (owner employee) and TXT for another student
    const pngDoc = await h.documents.upload(
      empOwnerActor,
      { studentId: stuAyeshaId, category: "Passport" },
      {
        originalname: "954b7194-ace7-4469-8b9f-06c935c8dcf3-Photoroom.png",
        mimetype: "image/png",
        buffer: VALID_PNG,
        size: VALID_PNG.byteLength,
      },
    );
    const pdfDoc = await h.documents.upload(
      empOwnerActor,
      { studentId: stuAyeshaId, category: "Offer Letter" },
      {
        originalname: "offer-letter.pdf",
        mimetype: "application/pdf",
        buffer: VALID_PDF,
        size: VALID_PDF.byteLength,
      },
    );
    const otherDoc = await h.documents.upload(
      empOtherActor,
      { studentId: stuOtherId, category: "Other" },
      {
        originalname: "notes.txt",
        mimetype: "text/plain",
        buffer: VALID_TXT,
        size: VALID_TXT.byteLength,
      },
    );

    const pngPath = join(tempRoot, h.docs[0].storageKey);
    const pdfPath = join(tempRoot, h.docs[1].storageKey);
    const otherPath = join(tempRoot, h.docs[2].storageKey);
    assert.equal(existsSync(pngPath), true);
    assert.equal(existsSync(pdfPath), true);
    assert.equal(existsSync(otherPath), true);

    // 2. Preview PNG inline + Download PNG as attachment with exact bytes
    const pngPreview = makeMockResponse();
    await h.controller.preview(empOwnerActor, pngDoc.id, pngPreview.res as never);
    const pngPreviewBytes = await pngPreview.finished;
    assert.deepEqual(pngPreviewBytes, VALID_PNG);
    assert.match(pngPreview.headers["content-disposition"], /^inline;/);
    assert.equal(pngPreview.headers["content-type"], "image/png");
    assert.equal(pngPreview.headers["x-content-type-options"], "nosniff");
    assert.equal(pngPreview.headers["cache-control"], "private, no-store");

    const pngDl = makeMockResponse();
    await h.controller.download(empOwnerActor, pngDoc.id, pngDl.res as never);
    const pngDlBytes = await pngDl.finished;
    assert.deepEqual(pngDlBytes, VALID_PNG);
    assert.match(pngDl.headers["content-disposition"], /^attachment;/);

    // 3. Preview PDF inline & verify TXT falls back to attachment on preview
    const pdfPreview = makeMockResponse();
    await h.controller.preview(empOwnerActor, pdfDoc.id, pdfPreview.res as never);
    assert.deepEqual(await pdfPreview.finished, VALID_PDF);
    assert.match(pdfPreview.headers["content-disposition"], /^inline;/);
    assert.equal(pdfPreview.headers["content-type"], "application/pdf");

    const txtPreview = makeMockResponse();
    await h.controller.preview(empOtherActor, otherDoc.id, txtPreview.res as never);
    assert.deepEqual(await txtPreview.finished, VALID_TXT);
    assert.match(txtPreview.headers["content-disposition"], /^attachment;/);

    // 4. Unauthorized employee cannot view, download, or delete Ayesha's documents
    await assert.rejects(() => h.documents.findOne(empOtherActor, pngDoc.id), NotFoundException);
    await assert.rejects(() => h.documents.openDownload(empOtherActor, pngDoc.id), NotFoundException);
    await assert.rejects(() => h.documents.remove(empOtherActor, pngDoc.id), NotFoundException);

    // 5. Soft-delete PNG to Trash -> disappears from active list, appears in Trash, file preserved
    const delRes = await h.documents.remove(empOwnerActor, pngDoc.id);
    assert.deepEqual(delRes, { deleted: true, archived: true, id: pngDoc.id });
    assert.equal(existsSync(pngPath), true, "soft-delete must preserve physical file");
    const activeAfterDelete = await h.documents.list(empOwnerActor, { studentId: stuAyeshaId });
    assert.deepEqual(
      activeAfterDelete.data.map((d) => d.id),
      [pdfDoc.id],
    );
    const trashList = await h.archive.listArchived(adminActor, { entityType: "document" });
    assert.deepEqual(
      trashList.data.map((item) => item.id),
      [pngDoc.id],
    );

    // 6. Restore PNG -> works again for view and download
    await h.archive.restoreRecord(adminActor, "document", pngDoc.id);
    const restoredDownload = await h.documents.openDownload(empOwnerActor, pngDoc.id, "download");
    assert.deepEqual(await readStreamToBuffer(restoredDownload.stream), VALID_PNG);

    // 7. Soft-delete & permanently delete PNG -> physical file unlinked, other student's doc intact
    await h.documents.remove(empOwnerActor, pngDoc.id);
    const permRes = await h.archive.permanentlyDeleteRecord(adminActor, "document", pngDoc.id);
    assert.deepEqual(permRes, { deleted: true, entityType: "document", id: pngDoc.id });
    assert.equal(existsSync(pngPath), false, "permanent delete must remove physical file");
    assert.equal(existsSync(pdfPath), true, "unrelated doc file must stay intact");
    assert.equal(existsSync(otherPath), true, "other student doc file must stay intact");
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("pending Document.archivedAt migration falls back safely for read/preview/download/update and returns clear 503 on delete", async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "pel-docs-migration-compat-"));
  try {
    const h = createHarness(tempRoot);
    const pngDoc = await h.documents.upload(
      empOwnerActor,
      { studentId: stuAyeshaId, category: "Passport" },
      {
        originalname: "954b7194-ace7-4469-8b9f-06c935c8dcf3-Photoroom.png",
        mimetype: "image/png",
        buffer: VALID_PNG,
        size: VALID_PNG.byteLength,
      },
    );

    // Simulate production DB before 20261228000000_trash_document_soft_delete is applied
    h.setMissingDocArchiveColumn(true);

    // List, View, Preview, Download, Update, AddNote all continue to work
    const listed = await h.documents.list(empOwnerActor, { studentId: stuAyeshaId });
    assert.equal(listed.data.length, 1);

    const viewed = await h.documents.findOne(empOwnerActor, pngDoc.id);
    assert.equal(viewed.id, pngDoc.id);

    const preview = await h.documents.openDownload(empOwnerActor, pngDoc.id, "preview");
    assert.deepEqual(await readStreamToBuffer(preview.stream), VALID_PNG);

    const downloaded = await h.documents.openDownload(empOwnerActor, pngDoc.id, "download");
    assert.deepEqual(await readStreamToBuffer(downloaded.stream), VALID_PNG);

    const updated = await h.documents.update(empOwnerActor, pngDoc.id, { description: "Passport scan" });
    assert.equal(updated.description, "Passport scan");

    const noted = await h.documents.addNote(empOwnerActor, pngDoc.id, { note: "Clear scan" });
    assert.equal(noted.id, pngDoc.id);

    // Unauthorized employee is still blocked even in fallback mode
    await assert.rejects(() => h.documents.findOne(empOtherActor, pngDoc.id), NotFoundException);
    await assert.rejects(() => h.documents.openDownload(empOtherActor, pngDoc.id), NotFoundException);

    // Delete returns actionable 503 instead of crashing with generic 500
    await assert.rejects(
      () => h.documents.remove(empOwnerActor, pngDoc.id),
      (err: unknown) =>
        err instanceof ServiceUnavailableException &&
        err.message.includes(DOCUMENT_ARCHIVE_MIGRATION_ID),
    );
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("missing physical file on disk returns clear 404 without leaking server storage path", async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "pel-docs-missing-"));
  try {
    const h = createHarness(tempRoot);
    const doc = await h.documents.upload(
      empOwnerActor,
      { studentId: stuAyeshaId, category: "Passport" },
      {
        originalname: "passport.png",
        mimetype: "image/png",
        buffer: VALID_PNG,
        size: VALID_PNG.byteLength,
      },
    );
    rmSync(join(tempRoot, h.docs[0].storageKey));

    await assert.rejects(
      () => h.documents.openDownload(empOwnerActor, doc.id, "download"),
      (err: unknown) =>
        err instanceof NotFoundException &&
        err.message.includes("unavailable on the server") &&
        !err.message.includes(tempRoot),
    );
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("storage keys use POSIX separators on upload, resolve legacy Windows backslash keys on read, and reject traversal", async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "pel-docs-storage-keys-"));
  try {
    const h = createHarness(tempRoot);
    const uploaded = await h.documents.upload(
      empOwnerActor,
      { studentId: stuAyeshaId, category: "Passport" },
      {
        originalname: "scan.png",
        mimetype: "image/png",
        buffer: VALID_PNG,
        size: VALID_PNG.byteLength,
      },
    );
    const storedKey = h.docs[0].storageKey;
    assert.equal(storedKey.includes("\\"), false, "new storage keys must use POSIX '/'");

    // Simulate legacy record stored with Windows backslash separator
    h.docs[0].storageKey = storedKey.replaceAll("/", "\\");
    const dl = await h.documents.openDownload(empOwnerActor, uploaded.id, "download");
    assert.deepEqual(await readStreamToBuffer(dl.stream), VALID_PNG);

    // Traversal and absolute paths are still blocked
    h.docs[0].storageKey = "../escape.png";
    await assert.rejects(
      () => h.documents.openDownload(empOwnerActor, uploaded.id, "download"),
      /Invalid storage key/,
    );
    h.docs[0].storageKey = "/etc/passwd";
    await assert.rejects(
      () => h.documents.openDownload(empOwnerActor, uploaded.id, "download"),
      /Invalid storage key/,
    );
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("openDownload destroys ReadStream when auditLog.create throws, preventing file descriptor leaks", async () => {
  let destroyed = false;
  const fakeStream = new Readable({ read() {} });
  fakeStream.on("close", () => {
    destroyed = true;
  });
  const origDestroy = fakeStream.destroy.bind(fakeStream);
  fakeStream.destroy = ((err?: Error) => {
    destroyed = true;
    return origDestroy(err);
  }) as typeof fakeStream.destroy;

  const prisma = {
    user: { findMany: async () => [] },
    document: {
      findFirst: async () => ({
        id: "doc-leak-test",
        originalName: "passport.png",
        mimeType: "image/png",
        storageKey: `${orgId}/passport.png`,
      }),
    },
    auditLog: {
      create: async () => {
        throw new Error("DB audit failure");
      },
    },
  } as unknown as PrismaService;

  const storage = {
    openReadStream: async () => ({ stream: fakeStream, sizeBytes: VALID_PNG.byteLength }),
  } as unknown as DocumentStorageService;

  const service = new DocumentsService(prisma, new AccessScopeService(prisma), storage);
  await assert.rejects(
    () => service.openDownload(adminActor, "doc-leak-test", "preview"),
    /DB audit failure/,
  );
  assert.equal(destroyed, true, "ReadStream must be destroyed when auditLog.create fails");
});

test("streamDocument normalizes parameterized Content-Type for inline PDF preview and destroys stream on client disconnect", async () => {
  const closeHandlers: Array<() => void> = [];
  let streamDestroyed = false;
  const fakeStream = new Readable({ read() {} });
  const origDestroy = fakeStream.destroy.bind(fakeStream);
  fakeStream.destroy = ((err?: Error) => {
    streamDestroyed = true;
    return origDestroy(err);
  }) as typeof fakeStream.destroy;

  const mockService = {
    openDownload: async () => ({
      stream: fakeStream,
      sizeBytes: VALID_PDF.byteLength,
      mimeType: "application/pdf; charset=binary",
      originalName: "offer.pdf",
    }),
  } as unknown as DocumentsService;

  const controller = new DocumentsController(mockService);
  const headers: Record<string, string> = {};
  const res = {
    headersSent: false,
    writableEnded: false,
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
    once(event: string, cb: () => void) {
      if (event === "close") closeHandlers.push(cb);
      return res;
    },
    on() {
      return res;
    },
    removeListener() {
      return res;
    },
    emit() {
      return false;
    },
    write() {
      return true;
    },
    end() {
      res.writableEnded = true;
    },
    destroy() {},
  };

  await controller.preview(adminActor, "doc-pdf", res as never);
  assert.equal(headers["content-type"], "application/pdf");
  assert.match(headers["content-disposition"], /^inline;/);
  assert.ok(closeHandlers.length > 0, "streamDocument must listen for premature response close");
  for (const handler of closeHandlers) handler();
  assert.equal(streamDestroyed, true, "stream must be destroyed if client disconnects before end");
});

test("ArchiveService reports migration pending on list and returns 503 on document Trash actions when column is missing", async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "pel-docs-archive-mig-"));
  try {
    const h = createHarness(tempRoot);
    const doc = await h.documents.upload(
      empOwnerActor,
      { studentId: stuAyeshaId, category: "Passport" },
      {
        originalname: "passport.png",
        mimetype: "image/png",
        buffer: VALID_PNG,
        size: VALID_PNG.byteLength,
      },
    );
    h.setMissingDocArchiveColumn(true);

    const listed = await h.archive.listArchived(adminActor, { entityType: "document" });
    assert.equal(listed.documentMigrationPending, true);
    assert.match(listed.notice ?? "", new RegExp(DOCUMENT_ARCHIVE_MIGRATION_ID));

    await assert.rejects(
      () => h.archive.archiveRecord(adminActor, "document", doc.id),
      (err: unknown) =>
        err instanceof ServiceUnavailableException &&
        err.message.includes(DOCUMENT_ARCHIVE_MIGRATION_ID),
    );
    await assert.rejects(
      () => h.archive.restoreRecord(adminActor, "document", doc.id),
      (err: unknown) =>
        err instanceof ServiceUnavailableException &&
        err.message.includes(DOCUMENT_ARCHIVE_MIGRATION_ID),
    );
    await assert.rejects(
      () => h.archive.permanentlyDeleteRecord(adminActor, "document", doc.id),
      (err: unknown) =>
        err instanceof ServiceUnavailableException &&
        err.message.includes(DOCUMENT_ARCHIVE_MIGRATION_ID),
    );
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("RBAC role definitions enforce documents.delete on Administrator only while Manager and Employee retain view/upload", () => {
  const adminRole = SYSTEM_ROLE_DEFINITIONS.find((r) => r.key === SYSTEM_ROLE_KEYS.ADMIN)!;
  const managerRole = SYSTEM_ROLE_DEFINITIONS.find((r) => r.key === SYSTEM_ROLE_KEYS.MANAGER)!;
  const employeeRole = SYSTEM_ROLE_DEFINITIONS.find((r) => r.key === SYSTEM_ROLE_KEYS.EMPLOYEE)!;

  assert.equal(adminRole.permissionKeys.includes("documents.delete"), true);
  assert.equal(managerRole.permissionKeys.includes("documents.view"), true);
  assert.equal(managerRole.permissionKeys.includes("documents.upload"), true);
  assert.equal(managerRole.permissionKeys.includes("documents.review"), true);
  assert.equal(managerRole.permissionKeys.includes("documents.delete"), false);
  assert.equal(employeeRole.permissionKeys.includes("documents.view"), true);
  assert.equal(employeeRole.permissionKeys.includes("documents.upload"), true);
  assert.equal(employeeRole.permissionKeys.includes("documents.review"), false);
  assert.equal(employeeRole.permissionKeys.includes("documents.delete"), false);
});

