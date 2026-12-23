-- Additive Phase 1 RBAC & Team Hierarchy migration.
--
-- MySQL DDL is non-transactional. This migration is intentionally forward-only
-- and is not safe to rerun after a partial failure. Before execution:
--   1. Confirm the database matches the checked-in MySQL baseline.
--   2. Stop application writes and take a verified pre-migration backup.
--   3. Apply this migration once from a migration-capable account.
--
-- On any failure, stop the application and restore the verified pre-migration
-- backup. Do not manually continue or rerun this file. See RECOVERY.md.

-- AlterTable: Add team hierarchy and onboarding/profile fields to User
ALTER TABLE `User`
    ADD COLUMN `jobTitle` VARCHAR(120) NULL,
    ADD COLUMN `department` VARCHAR(120) NULL,
    ADD COLUMN `joiningDate` DATE NULL,
    ADD COLUMN `managerId` CHAR(36) NULL,
    ADD COLUMN `mustChangePassword` BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX `User_organizationId_managerId_idx` ON `User`(`organizationId`, `managerId`);

-- AddForeignKey (enforces same-organization manager relationship at database level)
ALTER TABLE `User` ADD CONSTRAINT `User_managerId_organizationId_fkey`
    FOREIGN KEY (`managerId`, `organizationId`) REFERENCES `User`(`id`, `organizationId`)
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- Seed granular permission catalog idempotently without disturbing existing permissions
INSERT INTO `Permission` (`id`, `key`, `name`, `description`, `createdAt`, `updatedAt`)
VALUES
    (UUID(), 'dashboard.view.org', 'View organization dashboard', 'View organization-wide dashboard metrics and activity.', NOW(3), NOW(3)),
    (UUID(), 'dashboard.view.team', 'View team dashboard', 'View team-scoped dashboard metrics and activity.', NOW(3), NOW(3)),
    (UUID(), 'dashboard.view.self', 'View personal dashboard', 'View dashboard metrics and activity for assigned records.', NOW(3), NOW(3)),
    (UUID(), 'employees.view', 'View employees', 'Access the employee module within permitted scope.', NOW(3), NOW(3)),
    (UUID(), 'employees.view.all', 'View all employees', 'View all employee accounts across the organization.', NOW(3), NOW(3)),
    (UUID(), 'employees.view.team', 'View team employees', 'View employees assigned directly to your team.', NOW(3), NOW(3)),
    (UUID(), 'employees.manage', 'Manage employees', 'Create invited employee accounts, update profiles, and activate or deactivate non-admin accounts.', NOW(3), NOW(3)),
    (UUID(), 'employees.assign_manager', 'Assign employee managers', 'Assign or change an employee''s reporting manager.', NOW(3), NOW(3)),
    (UUID(), 'roles.view', 'View roles and permissions', 'View roles and permission assignments in the organization.', NOW(3), NOW(3)),
    (UUID(), 'roles.manage', 'Manage roles and permissions', 'Create custom roles, configure permissions, and assign roles to employees.', NOW(3), NOW(3)),
    (UUID(), 'students.view', 'View students', 'Access student records within permitted scope.', NOW(3), NOW(3)),
    (UUID(), 'students.view.all', 'View all students', 'View every student record in the organization.', NOW(3), NOW(3)),
    (UUID(), 'students.view.team', 'View team students', 'View students assigned to you or your direct team members.', NOW(3), NOW(3)),
    (UUID(), 'students.view.assigned', 'View assigned students', 'View students assigned directly to your account.', NOW(3), NOW(3)),
    (UUID(), 'students.create', 'Create students', 'Register new student records.', NOW(3), NOW(3)),
    (UUID(), 'students.manage', 'Manage students', 'Create and update permitted student records.', NOW(3), NOW(3)),
    (UUID(), 'students.update.all', 'Update all students', 'Update any student record in the organization.', NOW(3), NOW(3)),
    (UUID(), 'students.update.team', 'Update team students', 'Update students assigned to you or your team.', NOW(3), NOW(3)),
    (UUID(), 'students.update.assigned', 'Update assigned students', 'Update students assigned directly to your account.', NOW(3), NOW(3)),
    (UUID(), 'students.assign', 'Assign students', 'Assign or reassign students within permitted team scope.', NOW(3), NOW(3)),
    (UUID(), 'leads.view', 'View leads', 'Access leads and enquiries within permitted scope.', NOW(3), NOW(3)),
    (UUID(), 'leads.view.all', 'View all leads', 'View all leads and enquiries in the organization.', NOW(3), NOW(3)),
    (UUID(), 'leads.view.team', 'View team leads', 'View leads assigned to you or your team.', NOW(3), NOW(3)),
    (UUID(), 'leads.view.assigned', 'View assigned leads', 'View leads assigned directly to your account.', NOW(3), NOW(3)),
    (UUID(), 'leads.manage', 'Manage leads', 'Create and update permitted leads and follow-ups.', NOW(3), NOW(3)),
    (UUID(), 'leads.assign', 'Assign leads', 'Assign or reassign leads within permitted scope.', NOW(3), NOW(3)),
    (UUID(), 'leads.convert', 'Convert leads to students', 'Convert qualified leads into student records.', NOW(3), NOW(3)),
    (UUID(), 'applications.view', 'View applications', 'Access university applications within permitted scope.', NOW(3), NOW(3)),
    (UUID(), 'applications.view.all', 'View all applications', 'View all applications in the organization.', NOW(3), NOW(3)),
    (UUID(), 'applications.view.team', 'View team applications', 'View applications for your team.', NOW(3), NOW(3)),
    (UUID(), 'applications.view.assigned', 'View assigned applications', 'View applications assigned directly to your account.', NOW(3), NOW(3)),
    (UUID(), 'applications.manage', 'Manage applications', 'Create and update permitted application progress.', NOW(3), NOW(3)),
    (UUID(), 'applications.assign', 'Assign applications', 'Assign applications within permitted scope.', NOW(3), NOW(3)),
    (UUID(), 'documents.view', 'View documents', 'View documents for permitted student records.', NOW(3), NOW(3)),
    (UUID(), 'documents.upload', 'Upload documents', 'Upload documents for permitted student records.', NOW(3), NOW(3)),
    (UUID(), 'documents.review', 'Review documents', 'Approve, reject, or review uploaded documents.', NOW(3), NOW(3)),
    (UUID(), 'tasks.view', 'View tasks', 'View tasks and follow-ups within permitted scope.', NOW(3), NOW(3)),
    (UUID(), 'tasks.view.all', 'View all tasks', 'View all tasks across the organization.', NOW(3), NOW(3)),
    (UUID(), 'tasks.view.team', 'View team tasks', 'View tasks assigned to you or your team.', NOW(3), NOW(3)),
    (UUID(), 'tasks.view.assigned', 'View assigned tasks', 'View tasks assigned directly to your account.', NOW(3), NOW(3)),
    (UUID(), 'tasks.manage', 'Manage tasks', 'Create and update permitted tasks and follow-ups.', NOW(3), NOW(3)),
    (UUID(), 'tasks.assign', 'Assign tasks', 'Assign tasks to team members.', NOW(3), NOW(3)),
    (UUID(), 'reports.view.all', 'View organization reports', 'Access organization-wide analytics and reports.', NOW(3), NOW(3)),
    (UUID(), 'reports.view.team', 'View team reports', 'Access team-scoped analytics and reports.', NOW(3), NOW(3)),
    (UUID(), 'settings.options.manage', 'Manage system options', 'Add, edit, and deactivate countries, universities, programs, and dropdown options.', NOW(3), NOW(3)),
    (UUID(), 'settings.org.manage', 'Manage organization settings', 'Update organization profile and workspace configuration.', NOW(3), NOW(3))
ON DUPLICATE KEY UPDATE
    `id` = `id`;

-- Ensure Manager and Employee system roles exist for every existing organization.
-- A custom role with the reserved key is left untouched; no system role is
-- created when that key is already in use.
INSERT INTO `Role` (`id`, `organizationId`, `name`, `key`, `description`, `isSystem`, `createdAt`, `updatedAt`)
SELECT UUID(), o.`id`, 'Manager', 'manager', 'Team manager with access to assigned team records, team reports, and task/lead assignment.', true, NOW(3), NOW(3)
FROM `Organization` o
WHERE NOT EXISTS (
    SELECT 1 FROM `Role` r WHERE r.`organizationId` = o.`id` AND r.`key` = 'manager'
);

INSERT INTO `Role` (`id`, `organizationId`, `name`, `key`, `description`, `isSystem`, `createdAt`, `updatedAt`)
SELECT UUID(), o.`id`, 'Employee', 'employee', 'Counsellor or staff member with access restricted to assigned students, leads, applications, documents, and tasks.', true, NOW(3), NOW(3)
FROM `Organization` o
WHERE NOT EXISTS (
    SELECT 1 FROM `Role` r WHERE r.`organizationId` = o.`id` AND r.`key` = 'employee'
);

-- Ensure existing administrator system roles retain full access to all
-- permissions. Custom roles are deliberately excluded.
INSERT INTO `RolePermission` (`id`, `roleId`, `permissionId`, `createdAt`)
SELECT UUID(), r.`id`, p.`id`, NOW(3)
FROM `Role` r
CROSS JOIN `Permission` p
WHERE r.`key` = 'admin'
  AND r.`isSystem` = true
  AND NOT EXISTS (
      SELECT 1 FROM `RolePermission` rp WHERE rp.`roleId` = r.`id` AND rp.`permissionId` = p.`id`
  );

-- Seed default permissions only for the Manager system role.
INSERT INTO `RolePermission` (`id`, `roleId`, `permissionId`, `createdAt`)
SELECT UUID(), r.`id`, p.`id`, NOW(3)
FROM `Role` r
INNER JOIN `Permission` p ON p.`key` IN (
    'dashboard.view.team',
    'employees.view',
    'employees.view.team',
    'roles.view',
    'students.view',
    'students.view.team',
    'students.create',
    'students.manage',
    'students.update.team',
    'students.assign',
    'leads.view',
    'leads.view.team',
    'leads.manage',
    'leads.assign',
    'leads.convert',
    'applications.view',
    'applications.view.team',
    'applications.manage',
    'applications.assign',
    'documents.view',
    'documents.upload',
    'documents.review',
    'tasks.view',
    'tasks.view.team',
    'tasks.manage',
    'tasks.assign',
    'reports.view.team'
)
WHERE r.`key` = 'manager'
  AND r.`isSystem` = true
  AND NOT EXISTS (
      SELECT 1 FROM `RolePermission` rp WHERE rp.`roleId` = r.`id` AND rp.`permissionId` = p.`id`
  );

-- Seed default permissions only for the Employee system role.
INSERT INTO `RolePermission` (`id`, `roleId`, `permissionId`, `createdAt`)
SELECT UUID(), r.`id`, p.`id`, NOW(3)
FROM `Role` r
INNER JOIN `Permission` p ON p.`key` IN (
    'dashboard.view.self',
    'students.view',
    'students.view.assigned',
    'students.create',
    'students.manage',
    'students.update.assigned',
    'leads.view',
    'leads.view.assigned',
    'leads.manage',
    'leads.convert',
    'applications.view',
    'applications.view.assigned',
    'applications.manage',
    'documents.view',
    'documents.upload',
    'tasks.view',
    'tasks.view.assigned',
    'tasks.manage'
)
WHERE r.`key` = 'employee'
  AND r.`isSystem` = true
  AND NOT EXISTS (
      SELECT 1 FROM `RolePermission` rp WHERE rp.`roleId` = r.`id` AND rp.`permissionId` = p.`id`
  );
