import { Prisma } from "../generated/prisma/client";

export const DOCUMENT_ARCHIVE_MIGRATION_ID =
  "20261228000000_trash_document_soft_delete";

export const DOCUMENT_ARCHIVE_MIGRATION_NOTICE =
  `Document Trash requires database migration ${DOCUMENT_ARCHIVE_MIGRATION_ID} to be applied.`;

const NON_DOCUMENT_ARCHIVE_TABLE_RE =
  /\b(?:Student|Lead|Application|Task)\W+(?:archivedAt|archivedByUserId)\b/i;

/**
 * Detects database/client mismatches specifically for the optional
 * Document.archivedAt / Document.archivedByUserId columns before the
 * soft-delete migration has been applied.
 */
export function isMissingDocumentArchiveColumnError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;

  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2022"
  ) {
    const column = String(error.meta?.column ?? "");
    const message = error.message ?? "";
    if (
      NON_DOCUMENT_ARCHIVE_TABLE_RE.test(column) ||
      NON_DOCUMENT_ARCHIVE_TABLE_RE.test(message)
    ) {
      return false;
    }
    return (
      /archivedAt|archivedByUserId/i.test(column) ||
      /archivedAt|archivedByUserId/i.test(message)
    );
  }

  if (error instanceof Prisma.PrismaClientValidationError) {
    const message = error.message ?? "";
    if (NON_DOCUMENT_ARCHIVE_TABLE_RE.test(message)) {
      return false;
    }
    return /archivedAt|archivedByUserId/i.test(message);
  }

  const message =
    error instanceof Error ? error.message : String(error);
  if (NON_DOCUMENT_ARCHIVE_TABLE_RE.test(message)) {
    return false;
  }
  return (
    /Unknown column.*(archivedAt|archivedByUserId)/i.test(message) ||
    /does not exist.*(archivedAt|archivedByUserId)/i.test(message) ||
    /Unknown (argument|field).*(archivedAt|archivedByUserId)/i.test(message)
  );
}
