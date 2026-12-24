-- PREPARED STAGING/LOCAL MIGRATION ONLY — DO NOT RUN AGAINST PRODUCTION WITHOUT APPROVAL
-- Adds database-backed notifications, favorites, saved filters, recently viewed records,
-- and safe archive/restore metadata columns on Student, Lead, Application, and Task.

ALTER TABLE `Student`
  ADD COLUMN `archivedAt` DATETIME(3) NULL,
  ADD COLUMN `archivedByUserId` CHAR(36) NULL,
  ADD INDEX `Student_organizationId_archivedAt_idx` (`organizationId`, `archivedAt`);

ALTER TABLE `Lead`
  ADD COLUMN `archivedAt` DATETIME(3) NULL,
  ADD COLUMN `archivedByUserId` CHAR(36) NULL,
  ADD INDEX `Lead_organizationId_archivedAt_idx` (`organizationId`, `archivedAt`);

ALTER TABLE `Application`
  ADD COLUMN `archivedAt` DATETIME(3) NULL,
  ADD COLUMN `archivedByUserId` CHAR(36) NULL,
  ADD INDEX `Application_organizationId_archivedAt_idx` (`organizationId`, `archivedAt`);

ALTER TABLE `Task`
  ADD COLUMN `archivedAt` DATETIME(3) NULL,
  ADD COLUMN `archivedByUserId` CHAR(36) NULL,
  ADD INDEX `Task_organizationId_archivedAt_idx` (`organizationId`, `archivedAt`);

CREATE TABLE `Notification` (
  `id` CHAR(36) NOT NULL,
  `organizationId` CHAR(36) NOT NULL,
  `userId` CHAR(36) NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `message` VARCHAR(500) NOT NULL,
  `entityType` VARCHAR(60) NULL,
  `entityId` CHAR(36) NULL,
  `isRead` BOOLEAN NOT NULL DEFAULT false,
  `readAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `Notification_organizationId_userId_isRead_createdAt_idx` (`organizationId`, `userId`, `isRead`, `createdAt`),
  CONSTRAINT `Notification_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `Notification_userId_organizationId_fkey` FOREIGN KEY (`userId`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `UserFavorite` (
  `id` CHAR(36) NOT NULL,
  `organizationId` CHAR(36) NOT NULL,
  `userId` CHAR(36) NOT NULL,
  `entityType` VARCHAR(60) NOT NULL,
  `entityId` CHAR(36) NOT NULL,
  `label` VARCHAR(200) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `UserFavorite_organizationId_userId_entityType_entityId_key` (`organizationId`, `userId`, `entityType`, `entityId`),
  INDEX `UserFavorite_organizationId_userId_createdAt_idx` (`organizationId`, `userId`, `createdAt`),
  CONSTRAINT `UserFavorite_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `UserFavorite_userId_organizationId_fkey` FOREIGN KEY (`userId`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `SavedFilter` (
  `id` CHAR(36) NOT NULL,
  `organizationId` CHAR(36) NOT NULL,
  `userId` CHAR(36) NOT NULL,
  `module` VARCHAR(60) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `filters` JSON NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `SavedFilter_organizationId_userId_module_idx` (`organizationId`, `userId`, `module`),
  CONSTRAINT `SavedFilter_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `SavedFilter_userId_organizationId_fkey` FOREIGN KEY (`userId`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `RecentRecordView` (
  `id` CHAR(36) NOT NULL,
  `organizationId` CHAR(36) NOT NULL,
  `userId` CHAR(36) NOT NULL,
  `entityType` VARCHAR(60) NOT NULL,
  `entityId` CHAR(36) NOT NULL,
  `label` VARCHAR(200) NOT NULL,
  `viewedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `RecentRecordView_organizationId_userId_entityType_entityId_key` (`organizationId`, `userId`, `entityType`, `entityId`),
  INDEX `RecentRecordView_organizationId_userId_viewedAt_idx` (`organizationId`, `userId`, `viewedAt`),
  CONSTRAINT `RecentRecordView_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `RecentRecordView_userId_organizationId_fkey` FOREIGN KEY (`userId`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `PasswordResetToken` (
  `id` CHAR(36) NOT NULL,
  `organizationId` CHAR(36) NOT NULL,
  `userId` CHAR(36) NOT NULL,
  `tokenHash` CHAR(64) NOT NULL,
  `expiresAt` DATETIME(3) NOT NULL,
  `usedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `PasswordResetToken_tokenHash_key` (`tokenHash`),
  INDEX `PasswordResetToken_organizationId_userId_expiresAt_idx` (`organizationId`, `userId`, `expiresAt`),
  INDEX `PasswordResetToken_expiresAt_idx` (`expiresAt`),
  CONSTRAINT `PasswordResetToken_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `PasswordResetToken_userId_organizationId_fkey` FOREIGN KEY (`userId`, `organizationId`) REFERENCES `User`(`id`, `organizationId`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
