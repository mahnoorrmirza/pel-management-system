-- Additive Phase 2 Complete CRM Modules migration (MySQL / MariaDB).
--
-- Non-destructive & forward-only:
--   - Never drops, truncates, or modifies existing records.
--   - Adds nullable/defaulted columns to Organization, User, and Student.
--   - Creates Lead, LeadContact, Application, ApplicationDeadline,
--     ApplicationStatusHistory, ApplicationUpdate, Document,
--     DocumentStatusHistory, DocumentReviewNote, Task, TaskStatusHistory,
--     FollowUp, SystemOption, and CustomFieldDefinition tables.
--   - Idempotently seeds new granular permission keys.
--
-- Before running in production:
--   1. Confirm the database matches the prior migration (20261217153000_rbac_team_hierarchy).
--   2. Stop application writes and take a verified backup.
--   3. Apply once via `npm run prisma:deploy`.

-- AlterTable: Organization
ALTER TABLE `Organization`
    ADD COLUMN `settings` JSON NULL;

-- AlterTable: User
ALTER TABLE `User`
    ADD COLUMN `preferences` JSON NULL;

-- AlterTable: Student
ALTER TABLE `Student`
    ADD COLUMN `createdByUserId` CHAR(36) NULL,
    ADD COLUMN `sourceLeadId` CHAR(36) NULL,
    ADD COLUMN `customFields` JSON NULL;

CREATE UNIQUE INDEX `Student_organizationId_sourceLeadId_key` ON `Student`(`organizationId`, `sourceLeadId`);
CREATE INDEX `Student_organizationId_createdByUserId_idx` ON `Student`(`organizationId`, `createdByUserId`);

ALTER TABLE `Student` ADD CONSTRAINT `Student_createdByUserId_organizationId_fkey`
    FOREIGN KEY (`createdByUserId`, `organizationId`) REFERENCES `User`(`id`, `organizationId`)
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable: Lead
CREATE TABLE `Lead` (
    `id` CHAR(36) NOT NULL,
    `organizationId` CHAR(36) NOT NULL,
    `reference` VARCHAR(32) NOT NULL,
    `fullName` VARCHAR(200) NOT NULL,
    `phone` VARCHAR(40) NOT NULL,
    `email` VARCHAR(254) NOT NULL,
    `city` VARCHAR(120) NOT NULL,
    `intendedDestination` VARCHAR(120) NOT NULL,
    `intendedDegree` VARCHAR(120) NOT NULL,
    `preferredSubject` VARCHAR(200) NOT NULL,
    `currentEducation` VARCHAR(200) NOT NULL,
    `academicScore` VARCHAR(100) NOT NULL,
    `englishProficiency` VARCHAR(120) NULL,
    `source` VARCHAR(100) NOT NULL,
    `status` VARCHAR(100) NOT NULL,
    `assignedEmployeeId` CHAR(36) NULL,
    `createdByUserId` CHAR(36) NULL,
    `enquiryDate` DATE NOT NULL,
    `followUpDate` DATE NULL,
    `followUpTaskId` CHAR(36) NULL,
    `notes` TEXT NULL,
    `convertedStudentId` CHAR(36) NULL,
    `convertedAt` DATETIME(3) NULL,
    `convertedByUserId` CHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Lead_organizationId_reference_key`(`organizationId`, `reference`),
    UNIQUE INDEX `Lead_convertedStudentId_organizationId_key`(`convertedStudentId`, `organizationId`),
    UNIQUE INDEX `Lead_id_organizationId_key`(`id`, `organizationId`),
    INDEX `Lead_organizationId_status_createdAt_idx`(`organizationId`, `status`, `createdAt`),
    INDEX `Lead_organizationId_assignedEmployeeId_idx`(`organizationId`, `assignedEmployeeId`),
    INDEX `Lead_organizationId_createdByUserId_idx`(`organizationId`, `createdByUserId`),
    INDEX `Lead_organizationId_followUpDate_idx`(`organizationId`, `followUpDate`),
    INDEX `Lead_organizationId_source_idx`(`organizationId`, `source`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `Lead` ADD CONSTRAINT `Lead_organizationId_fkey`
    FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Lead` ADD CONSTRAINT `Lead_assignedEmployeeId_organizationId_fkey`
    FOREIGN KEY (`assignedEmployeeId`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Lead` ADD CONSTRAINT `Lead_createdByUserId_organizationId_fkey`
    FOREIGN KEY (`createdByUserId`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Lead` ADD CONSTRAINT `Lead_convertedStudentId_organizationId_fkey`
    FOREIGN KEY (`convertedStudentId`, `organizationId`) REFERENCES `Student`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable: LeadContact
CREATE TABLE `LeadContact` (
    `id` CHAR(36) NOT NULL,
    `organizationId` CHAR(36) NOT NULL,
    `leadId` CHAR(36) NOT NULL,
    `authorUserId` CHAR(36) NULL,
    `note` TEXT NOT NULL,
    `followUpDate` DATE NULL,
    `contactedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LeadContact_organizationId_leadId_contactedAt_idx`(`organizationId`, `leadId`, `contactedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `LeadContact` ADD CONSTRAINT `LeadContact_organizationId_fkey`
    FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `LeadContact` ADD CONSTRAINT `LeadContact_leadId_organizationId_fkey`
    FOREIGN KEY (`leadId`, `organizationId`) REFERENCES `Lead`(`id`, `organizationId`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `LeadContact` ADD CONSTRAINT `LeadContact_authorUserId_organizationId_fkey`
    FOREIGN KEY (`authorUserId`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable: Application
CREATE TABLE `Application` (
    `id` CHAR(36) NOT NULL,
    `organizationId` CHAR(36) NOT NULL,
    `reference` VARCHAR(32) NOT NULL,
    `studentId` CHAR(36) NOT NULL,
    `country` VARCHAR(120) NOT NULL,
    `university` VARCHAR(250) NOT NULL,
    `program` VARCHAR(250) NOT NULL,
    `intake` VARCHAR(100) NOT NULL,
    `status` VARCHAR(100) NOT NULL,
    `visaStatus` ENUM('Not started', 'Documents pending', 'Submitted', 'Interview', 'Approved', 'Refused') NOT NULL DEFAULT 'Not started',
    `offerDetails` TEXT NULL,
    `submissionDate` DATE NULL,
    `assignedEmployeeId` CHAR(36) NULL,
    `createdByUserId` CHAR(36) NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Application_organizationId_reference_key`(`organizationId`, `reference`),
    UNIQUE INDEX `Application_id_organizationId_key`(`id`, `organizationId`),
    INDEX `Application_organizationId_status_createdAt_idx`(`organizationId`, `status`, `createdAt`),
    INDEX `Application_organizationId_studentId_idx`(`organizationId`, `studentId`),
    INDEX `Application_organizationId_assignedEmployeeId_idx`(`organizationId`, `assignedEmployeeId`),
    INDEX `Application_organizationId_createdByUserId_idx`(`organizationId`, `createdByUserId`),
    INDEX `Application_organizationId_country_idx`(`organizationId`, `country`),
    INDEX `Application_organizationId_visaStatus_idx`(`organizationId`, `visaStatus`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `Application` ADD CONSTRAINT `Application_organizationId_fkey`
    FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Application` ADD CONSTRAINT `Application_studentId_organizationId_fkey`
    FOREIGN KEY (`studentId`, `organizationId`) REFERENCES `Student`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Application` ADD CONSTRAINT `Application_assignedEmployeeId_organizationId_fkey`
    FOREIGN KEY (`assignedEmployeeId`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Application` ADD CONSTRAINT `Application_createdByUserId_organizationId_fkey`
    FOREIGN KEY (`createdByUserId`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable: ApplicationDeadline
CREATE TABLE `ApplicationDeadline` (
    `id` CHAR(36) NOT NULL,
    `organizationId` CHAR(36) NOT NULL,
    `applicationId` CHAR(36) NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `dueDate` DATE NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ApplicationDeadline_organizationId_applicationId_idx`(`organizationId`, `applicationId`),
    INDEX `ApplicationDeadline_organizationId_dueDate_idx`(`organizationId`, `dueDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `ApplicationDeadline` ADD CONSTRAINT `ApplicationDeadline_organizationId_fkey`
    FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `ApplicationDeadline` ADD CONSTRAINT `ApplicationDeadline_applicationId_organizationId_fkey`
    FOREIGN KEY (`applicationId`, `organizationId`) REFERENCES `Application`(`id`, `organizationId`) ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable: ApplicationStatusHistory
CREATE TABLE `ApplicationStatusHistory` (
    `id` CHAR(36) NOT NULL,
    `organizationId` CHAR(36) NOT NULL,
    `applicationId` CHAR(36) NOT NULL,
    `status` VARCHAR(100) NOT NULL,
    `note` TEXT NULL,
    `changedById` CHAR(36) NULL,
    `changedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ApplicationStatusHistory_organizationId_applicationId_chan_idx`(`organizationId`, `applicationId`, `changedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `ApplicationStatusHistory` ADD CONSTRAINT `ApplicationStatusHistory_organizationId_fkey`
    FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `ApplicationStatusHistory` ADD CONSTRAINT `ApplicationStatusHistory_applicationId_organizationId_fkey`
    FOREIGN KEY (`applicationId`, `organizationId`) REFERENCES `Application`(`id`, `organizationId`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `ApplicationStatusHistory` ADD CONSTRAINT `ApplicationStatusHistory_changedById_organizationId_fkey`
    FOREIGN KEY (`changedById`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable: ApplicationUpdate
CREATE TABLE `ApplicationUpdate` (
    `id` CHAR(36) NOT NULL,
    `organizationId` CHAR(36) NOT NULL,
    `applicationId` CHAR(36) NOT NULL,
    `text` TEXT NOT NULL,
    `createdById` CHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ApplicationUpdate_organizationId_applicationId_createdAt_idx`(`organizationId`, `applicationId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `ApplicationUpdate` ADD CONSTRAINT `ApplicationUpdate_organizationId_fkey`
    FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `ApplicationUpdate` ADD CONSTRAINT `ApplicationUpdate_applicationId_organizationId_fkey`
    FOREIGN KEY (`applicationId`, `organizationId`) REFERENCES `Application`(`id`, `organizationId`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `ApplicationUpdate` ADD CONSTRAINT `ApplicationUpdate_createdById_organizationId_fkey`
    FOREIGN KEY (`createdById`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable: Document
CREATE TABLE `Document` (
    `id` CHAR(36) NOT NULL,
    `organizationId` CHAR(36) NOT NULL,
    `studentId` CHAR(36) NOT NULL,
    `applicationId` CHAR(36) NULL,
    `category` VARCHAR(120) NOT NULL,
    `originalName` VARCHAR(255) NOT NULL,
    `mimeType` VARCHAR(150) NOT NULL,
    `sizeBytes` INT NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `storageProvider` VARCHAR(32) NOT NULL DEFAULT 'local',
    `storageKey` VARCHAR(255) NOT NULL,
    `status` ENUM('Pending', 'Uploaded', 'Under Review', 'Approved', 'Rejected', 'Expired') NOT NULL DEFAULT 'Uploaded',
    `description` TEXT NULL,
    `uploadedByUserId` CHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Document_storageKey_key`(`storageKey`),
    UNIQUE INDEX `Document_id_organizationId_key`(`id`, `organizationId`),
    INDEX `Document_organizationId_studentId_idx`(`organizationId`, `studentId`),
    INDEX `Document_organizationId_applicationId_idx`(`organizationId`, `applicationId`),
    INDEX `Document_organizationId_status_idx`(`organizationId`, `status`),
    INDEX `Document_organizationId_category_idx`(`organizationId`, `category`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `Document` ADD CONSTRAINT `Document_organizationId_fkey`
    FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Document` ADD CONSTRAINT `Document_studentId_organizationId_fkey`
    FOREIGN KEY (`studentId`, `organizationId`) REFERENCES `Student`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Document` ADD CONSTRAINT `Document_applicationId_organizationId_fkey`
    FOREIGN KEY (`applicationId`, `organizationId`) REFERENCES `Application`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Document` ADD CONSTRAINT `Document_uploadedByUserId_organizationId_fkey`
    FOREIGN KEY (`uploadedByUserId`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable: DocumentStatusHistory
CREATE TABLE `DocumentStatusHistory` (
    `id` CHAR(36) NOT NULL,
    `organizationId` CHAR(36) NOT NULL,
    `documentId` CHAR(36) NOT NULL,
    `status` ENUM('Pending', 'Uploaded', 'Under Review', 'Approved', 'Rejected', 'Expired') NOT NULL,
    `note` TEXT NULL,
    `changedById` CHAR(36) NULL,
    `changedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `DocumentStatusHistory_organizationId_documentId_changedAt_idx`(`organizationId`, `documentId`, `changedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `DocumentStatusHistory` ADD CONSTRAINT `DocumentStatusHistory_organizationId_fkey`
    FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `DocumentStatusHistory` ADD CONSTRAINT `DocumentStatusHistory_documentId_organizationId_fkey`
    FOREIGN KEY (`documentId`, `organizationId`) REFERENCES `Document`(`id`, `organizationId`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `DocumentStatusHistory` ADD CONSTRAINT `DocumentStatusHistory_changedById_organizationId_fkey`
    FOREIGN KEY (`changedById`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable: DocumentReviewNote
CREATE TABLE `DocumentReviewNote` (
    `id` CHAR(36) NOT NULL,
    `organizationId` CHAR(36) NOT NULL,
    `documentId` CHAR(36) NOT NULL,
    `note` TEXT NOT NULL,
    `createdById` CHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `DocumentReviewNote_organizationId_documentId_createdAt_idx`(`organizationId`, `documentId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `DocumentReviewNote` ADD CONSTRAINT `DocumentReviewNote_organizationId_fkey`
    FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `DocumentReviewNote` ADD CONSTRAINT `DocumentReviewNote_documentId_organizationId_fkey`
    FOREIGN KEY (`documentId`, `organizationId`) REFERENCES `Document`(`id`, `organizationId`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `DocumentReviewNote` ADD CONSTRAINT `DocumentReviewNote_createdById_organizationId_fkey`
    FOREIGN KEY (`createdById`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable: Task
CREATE TABLE `Task` (
    `id` CHAR(36) NOT NULL,
    `organizationId` CHAR(36) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `description` TEXT NULL,
    `category` VARCHAR(120) NOT NULL,
    `priority` ENUM('Low', 'Medium', 'High', 'Urgent') NOT NULL DEFAULT 'Medium',
    `status` ENUM('Pending', 'In Progress', 'Completed', 'Cancelled') NOT NULL DEFAULT 'Pending',
    `dueAt` DATETIME(3) NOT NULL,
    `completedAt` DATETIME(3) NULL,
    `notes` TEXT NULL,
    `studentId` CHAR(36) NULL,
    `leadId` CHAR(36) NULL,
    `applicationId` CHAR(36) NULL,
    `assignedEmployeeId` CHAR(36) NULL,
    `createdByUserId` CHAR(36) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Task_id_organizationId_key`(`id`, `organizationId`),
    INDEX `Task_organizationId_status_dueAt_idx`(`organizationId`, `status`, `dueAt`),
    INDEX `Task_organizationId_assignedEmployeeId_status_idx`(`organizationId`, `assignedEmployeeId`, `status`),
    INDEX `Task_organizationId_createdByUserId_idx`(`organizationId`, `createdByUserId`),
    INDEX `Task_organizationId_studentId_idx`(`organizationId`, `studentId`),
    INDEX `Task_organizationId_leadId_idx`(`organizationId`, `leadId`),
    INDEX `Task_organizationId_applicationId_idx`(`organizationId`, `applicationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `Task` ADD CONSTRAINT `Task_organizationId_fkey`
    FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Task` ADD CONSTRAINT `Task_studentId_organizationId_fkey`
    FOREIGN KEY (`studentId`, `organizationId`) REFERENCES `Student`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Task` ADD CONSTRAINT `Task_leadId_organizationId_fkey`
    FOREIGN KEY (`leadId`, `organizationId`) REFERENCES `Lead`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Task` ADD CONSTRAINT `Task_applicationId_organizationId_fkey`
    FOREIGN KEY (`applicationId`, `organizationId`) REFERENCES `Application`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Task` ADD CONSTRAINT `Task_assignedEmployeeId_organizationId_fkey`
    FOREIGN KEY (`assignedEmployeeId`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Task` ADD CONSTRAINT `Task_createdByUserId_organizationId_fkey`
    FOREIGN KEY (`createdByUserId`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable: TaskStatusHistory
CREATE TABLE `TaskStatusHistory` (
    `id` CHAR(36) NOT NULL,
    `organizationId` CHAR(36) NOT NULL,
    `taskId` CHAR(36) NOT NULL,
    `status` ENUM('Pending', 'In Progress', 'Completed', 'Cancelled') NOT NULL,
    `note` TEXT NULL,
    `changedById` CHAR(36) NULL,
    `changedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TaskStatusHistory_organizationId_taskId_changedAt_idx`(`organizationId`, `taskId`, `changedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `TaskStatusHistory` ADD CONSTRAINT `TaskStatusHistory_organizationId_fkey`
    FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `TaskStatusHistory` ADD CONSTRAINT `TaskStatusHistory_taskId_organizationId_fkey`
    FOREIGN KEY (`taskId`, `organizationId`) REFERENCES `Task`(`id`, `organizationId`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `TaskStatusHistory` ADD CONSTRAINT `TaskStatusHistory_changedById_organizationId_fkey`
    FOREIGN KEY (`changedById`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable: FollowUp
CREATE TABLE `FollowUp` (
    `id` CHAR(36) NOT NULL,
    `organizationId` CHAR(36) NOT NULL,
    `taskId` CHAR(36) NULL,
    `studentId` CHAR(36) NULL,
    `leadId` CHAR(36) NULL,
    `interactionType` ENUM('Call', 'Message', 'Meeting', 'Other') NOT NULL DEFAULT 'Call',
    `authorUserId` CHAR(36) NULL,
    `notes` TEXT NOT NULL,
    `occurredAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `nextFollowUpAt` DATETIME(3) NULL,
    `nextFollowUpCompleted` DATETIME(3) NULL,

    INDEX `FollowUp_organizationId_occurredAt_idx`(`organizationId`, `occurredAt`),
    INDEX `FollowUp_organizationId_studentId_idx`(`organizationId`, `studentId`),
    INDEX `FollowUp_organizationId_leadId_idx`(`organizationId`, `leadId`),
    INDEX `FollowUp_organizationId_taskId_idx`(`organizationId`, `taskId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `FollowUp` ADD CONSTRAINT `FollowUp_organizationId_fkey`
    FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `FollowUp` ADD CONSTRAINT `FollowUp_taskId_organizationId_fkey`
    FOREIGN KEY (`taskId`, `organizationId`) REFERENCES `Task`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `FollowUp` ADD CONSTRAINT `FollowUp_studentId_organizationId_fkey`
    FOREIGN KEY (`studentId`, `organizationId`) REFERENCES `Student`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `FollowUp` ADD CONSTRAINT `FollowUp_leadId_organizationId_fkey`
    FOREIGN KEY (`leadId`, `organizationId`) REFERENCES `Lead`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `FollowUp` ADD CONSTRAINT `FollowUp_authorUserId_organizationId_fkey`
    FOREIGN KEY (`authorUserId`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable: SystemOption
CREATE TABLE `SystemOption` (
    `id` CHAR(36) NOT NULL,
    `organizationId` CHAR(36) NOT NULL,
    `group` ENUM('COUNTRIES', 'UNIVERSITIES', 'DEGREE_LEVELS', 'INTAKES', 'APPLICATION_STATUSES', 'LEAD_SOURCES', 'LEAD_STATUSES', 'DOCUMENT_CATEGORIES', 'TASK_CATEGORIES') NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `value` VARCHAR(120) NOT NULL,
    `sortOrder` INT NOT NULL DEFAULT 0,
    `isBuiltIn` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `SystemOption_organizationId_group_value_key`(`organizationId`, `group`, `value`),
    INDEX `SystemOption_organizationId_group_isActive_sortOrder_idx`(`organizationId`, `group`, `isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `SystemOption` ADD CONSTRAINT `SystemOption_organizationId_fkey`
    FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable: CustomFieldDefinition
CREATE TABLE `CustomFieldDefinition` (
    `id` CHAR(36) NOT NULL,
    `organizationId` CHAR(36) NOT NULL,
    `entityType` ENUM('STUDENT') NOT NULL DEFAULT 'STUDENT',
    `key` VARCHAR(80) NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `fieldType` ENUM('TEXT', 'TEXTAREA', 'NUMBER', 'DATE', 'SELECT', 'MULTI_SELECT', 'CHECKBOX', 'EMAIL', 'PHONE', 'URL') NOT NULL DEFAULT 'TEXT',
    `options` JSON NULL,
    `required` BOOLEAN NOT NULL DEFAULT false,
    `sortOrder` INT NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `CustomFieldDefinition_organizationId_entityType_key_key`(`organizationId`, `entityType`, `key`),
    INDEX `CustomFieldDefinition_organizationId_entityType_isActive_s_idx`(`organizationId`, `entityType`, `isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `CustomFieldDefinition` ADD CONSTRAINT `CustomFieldDefinition_organizationId_fkey`
    FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Seed additional granular permissions idempotently (supports all/team/assigned/created/none visibility scopes)
INSERT INTO `Permission` (`id`, `key`, `name`, `description`, `createdAt`, `updatedAt`)
VALUES
    (UUID(), 'students.view.created', 'View created students', 'View students you created.', NOW(3), NOW(3)),
    (UUID(), 'students.update.created', 'Update created students', 'Update students you created.', NOW(3), NOW(3)),
    (UUID(), 'leads.view.created', 'View created leads', 'View leads and enquiries you created.', NOW(3), NOW(3)),
    (UUID(), 'leads.update.all', 'Update all leads', 'Update any lead in the organization.', NOW(3), NOW(3)),
    (UUID(), 'leads.update.team', 'Update team leads', 'Update leads for your team.', NOW(3), NOW(3)),
    (UUID(), 'leads.update.assigned', 'Update assigned leads', 'Update leads assigned to you.', NOW(3), NOW(3)),
    (UUID(), 'leads.update.created', 'Update created leads', 'Update leads you created.', NOW(3), NOW(3)),
    (UUID(), 'applications.view.created', 'View created applications', 'View applications you created.', NOW(3), NOW(3)),
    (UUID(), 'applications.update.all', 'Update all applications', 'Update any application in the organization.', NOW(3), NOW(3)),
    (UUID(), 'applications.update.team', 'Update team applications', 'Update applications for your team.', NOW(3), NOW(3)),
    (UUID(), 'applications.update.assigned', 'Update assigned applications', 'Update applications assigned to you.', NOW(3), NOW(3)),
    (UUID(), 'applications.update.created', 'Update created applications', 'Update applications you created.', NOW(3), NOW(3)),
    (UUID(), 'documents.delete', 'Delete documents', 'Delete uploaded student or application documents.', NOW(3), NOW(3)),
    (UUID(), 'tasks.view.created', 'View created tasks', 'View tasks you created.', NOW(3), NOW(3)),
    (UUID(), 'tasks.update.all', 'Update all tasks', 'Update any task in the organization.', NOW(3), NOW(3)),
    (UUID(), 'tasks.update.team', 'Update team tasks', 'Update tasks for your team.', NOW(3), NOW(3)),
    (UUID(), 'tasks.update.assigned', 'Update assigned tasks', 'Update tasks assigned to you.', NOW(3), NOW(3)),
    (UUID(), 'tasks.update.created', 'Update created tasks', 'Update tasks you created.', NOW(3), NOW(3)),
    (UUID(), 'activity.view.all', 'View all activity', 'View organization-wide activity logs.', NOW(3), NOW(3)),
    (UUID(), 'activity.view.team', 'View team activity', 'View activity for your team records.', NOW(3), NOW(3)),
    (UUID(), 'activity.view.self', 'View own activity', 'View activity for your assigned records.', NOW(3), NOW(3)),
    (UUID(), 'settings.fields.manage', 'Manage custom student fields', 'Create, update, and deactivate custom student fields.', NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE
    `id` = `id`;

-- Ensure Administrator system roles receive all new permissions automatically
INSERT INTO `RolePermission` (`id`, `roleId`, `permissionId`, `createdAt`)
SELECT UUID(), r.`id`, p.`id`, NOW(3)
FROM `Role` r
CROSS JOIN `Permission` p
WHERE r.`key` = 'admin'
  AND r.`isSystem` = true
  AND NOT EXISTS (
      SELECT 1 FROM `RolePermission` rp WHERE rp.`roleId` = r.`id` AND rp.`permissionId` = p.`id`
  );

-- Grant team/self defaults to Manager system role
INSERT INTO `RolePermission` (`id`, `roleId`, `permissionId`, `createdAt`)
SELECT UUID(), r.`id`, p.`id`, NOW(3)
FROM `Role` r
INNER JOIN `Permission` p ON p.`key` IN (
    'leads.update.team',
    'applications.update.team',
    'tasks.update.team',
    'activity.view.team'
)
WHERE r.`key` = 'manager'
  AND r.`isSystem` = true
  AND NOT EXISTS (
      SELECT 1 FROM `RolePermission` rp WHERE rp.`roleId` = r.`id` AND rp.`permissionId` = p.`id`
  );

-- Grant assigned/created defaults to Employee system role
INSERT INTO `RolePermission` (`id`, `roleId`, `permissionId`, `createdAt`)
SELECT UUID(), r.`id`, p.`id`, NOW(3)
FROM `Role` r
INNER JOIN `Permission` p ON p.`key` IN (
    'leads.update.assigned',
    'applications.update.assigned',
    'tasks.update.assigned',
    'activity.view.self'
)
WHERE r.`key` = 'employee'
  AND r.`isSystem` = true
  AND NOT EXISTS (
      SELECT 1 FROM `RolePermission` rp WHERE rp.`roleId` = r.`id` AND rp.`permissionId` = p.`id`
  );
