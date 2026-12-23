SELECT IF(
  (SELECT COUNT(*) FROM `Organization`) = 3
  AND (SELECT COUNT(*) FROM `User`) = 5
  AND (SELECT COUNT(*) FROM `Student`) = 1,
  'PASS',
  'FAIL'
) AS existing_data_preserved;

SELECT IF(
  (SELECT COUNT(*) FROM `User` WHERE `jobTitle` IS NULL AND `department` IS NULL
    AND `joiningDate` IS NULL AND `managerId` IS NULL
    AND `mustChangePassword` = false) = 5,
  'PASS',
  'FAIL'
) AS user_defaults;

SELECT IF(
  (SELECT `name` FROM `Permission` WHERE `key` = 'students.view') =
    'Existing custom students.view name'
  AND (SELECT `description` FROM `Permission` WHERE `key` = 'students.view') =
    'Existing custom description',
  'PASS',
  'FAIL'
) AS existing_permission_preserved;

SELECT IF(
  (SELECT COUNT(*) FROM `RolePermission` rp
   JOIN `Role` r ON r.`id` = rp.`roleId`
   WHERE r.`key` = 'admin' AND r.`isSystem` = false) = 1,
  'PASS',
  'FAIL'
) AS custom_admin_role_not_elevated;

SELECT IF(
  (SELECT COUNT(*) FROM `RolePermission` rp
   JOIN `Role` r ON r.`id` = rp.`roleId`
   WHERE r.`key` IN ('manager', 'employee') AND r.`isSystem` = false) = 2,
  'PASS',
  'FAIL'
) AS custom_reserved_roles_not_elevated;

SELECT IF(
  (SELECT COUNT(*) FROM `RolePermission` rp
   JOIN `Role` r ON r.`id` = rp.`roleId`
   WHERE r.`key` = 'admin' AND r.`isSystem` = true
     AND r.`organizationId` = '11111111-1111-4111-8111-111111111111') = 46
  AND (SELECT COUNT(*) FROM `RolePermission` rp
       JOIN `Role` r ON r.`id` = rp.`roleId`
       WHERE r.`key` = 'admin' AND r.`isSystem` = true
         AND r.`organizationId` = '22222222-2222-4222-8222-222222222222') = 46,
  'PASS',
  'FAIL'
) AS system_admin_full_access;

SELECT IF(
  (SELECT COUNT(*) FROM `RolePermission` rp
   JOIN `Role` r ON r.`id` = rp.`roleId`
   WHERE r.`key` = 'manager' AND r.`isSystem` = true) = 28
  AND (SELECT COUNT(*) FROM `RolePermission` rp
       JOIN `Role` r ON r.`id` = rp.`roleId`
       WHERE r.`key` = 'employee' AND r.`isSystem` = true) = 18,
  'PASS',
  'FAIL'
) AS system_manager_employee_defaults;

SELECT IF(
  (SELECT COUNT(*) FROM `Role` r
   WHERE r.`organizationId` = '11111111-1111-4111-8111-111111111111'
     AND r.`key` = 'manager' AND r.`isSystem` = false) = 1
  AND (SELECT COUNT(*) FROM `Role` r
       WHERE r.`organizationId` = '11111111-1111-4111-8111-111111111111'
         AND r.`key` = 'employee' AND r.`isSystem` = false) = 1,
  'PASS',
  'FAIL'
) AS custom_reserved_roles_preserved;

SELECT IF(
  (SELECT COUNT(*) FROM `information_schema`.`COLUMNS`
   WHERE `TABLE_SCHEMA` = DATABASE()
     AND `TABLE_NAME` = 'User'
     AND `COLUMN_NAME` IN (
       'jobTitle', 'department', 'joiningDate', 'managerId',
       'mustChangePassword'
     )) = 5
  AND (SELECT COUNT(*) FROM `information_schema`.`STATISTICS`
       WHERE `TABLE_SCHEMA` = DATABASE()
         AND `TABLE_NAME` = 'User'
         AND `INDEX_NAME` = 'User_organizationId_managerId_idx') = 2
  AND (SELECT COUNT(*) FROM `information_schema`.`TABLE_CONSTRAINTS`
       WHERE `CONSTRAINT_SCHEMA` = DATABASE()
         AND `TABLE_NAME` = 'User'
         AND `CONSTRAINT_NAME` = 'User_managerId_organizationId_fkey'
         AND `CONSTRAINT_TYPE` = 'FOREIGN KEY') = 1,
  'PASS',
  'FAIL'
) AS schema_matches_prisma;
