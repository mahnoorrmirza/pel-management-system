-- PREPARED STAGING/LOCAL MIGRATION ONLY — DO NOT RUN AGAINST PRODUCTION WITHOUT APPROVAL
-- Adds soft-delete (Trash / Recycle Bin) columns and index on Document, matching
-- Student, Lead, Application, and Task from 20261224120000_workspace_enhancements.

ALTER TABLE `Document`
  ADD COLUMN `archivedAt` DATETIME(3) NULL,
  ADD COLUMN `archivedByUserId` CHAR(36) NULL,
  ADD INDEX `Document_organizationId_archivedAt_idx` (`organizationId`, `archivedAt`);
