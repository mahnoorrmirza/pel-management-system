import { Prisma } from "../generated/prisma/client";

export const DOCUMENT_ARCHIVE_MIGRATION_ID =
  "20261228000000_trash_document_soft_delete";

export const DOCUMENT_ARCHIVE_MIGRATION_NOTICE =
  `Document Trash requires database migration ${DOCUMENT_ARCHIVE_MIGRATION_ID} to be applied.`;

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
    return (
      /archivedAt|archivedByUserId/i.test(column) ||
      /archivedAt|archivedByUserId/i.test(message)
    );
  }

  if (error instanceof Prisma.PrismaClientValidationError) {
    return /archivedAt|archivedByUserId/i.test(error.message ?? "");
  }

  const message =
    error instanceof Error ? error.message : String(error);
  return (
    /Unknown column.*(archivedAt|archivedByUserId)/i.test(message) ||
    /does not exist.*(archivedAt|archivedByUserId)/i.test(message) ||
    /Unknown (argument|field).*(archivedAt|archivedByUserId)/i.test(message)
  );
}
