SELECT IF(
  (SELECT COUNT(*) FROM `Organization`) = 3
  AND (SELECT COUNT(*) FROM `User`) = 5
  AND (SELECT COUNT(*) FROM `Student`) = 1,
  'PASS',
  'FAIL'
) AS restored_data_preserved;

SELECT IF(
  (SELECT COUNT(*) FROM `information_schema`.`COLUMNS`
   WHERE `TABLE_SCHEMA` = DATABASE()
     AND `TABLE_NAME` = 'User'
     AND `COLUMN_NAME` IN (
       'jobTitle', 'department', 'joiningDate', 'managerId',
       'mustChangePassword'
     )) = 0
  AND (SELECT COUNT(*) FROM `information_schema`.`STATISTICS`
       WHERE `TABLE_SCHEMA` = DATABASE()
         AND `TABLE_NAME` = 'User'
         AND `INDEX_NAME` = 'User_organizationId_managerId_idx') = 0
  AND (SELECT COUNT(*) FROM `information_schema`.`TABLE_CONSTRAINTS`
       WHERE `CONSTRAINT_SCHEMA` = DATABASE()
         AND `TABLE_NAME` = 'User'
         AND `CONSTRAINT_NAME` = 'User_managerId_organizationId_fkey') = 0,
  'PASS',
  'FAIL'
) AS phase1_schema_absent;

SELECT IF(
  (SELECT COUNT(*) FROM `Permission`) = 2
  AND (SELECT COUNT(*) FROM `Role`) = 8
  AND (SELECT COUNT(*) FROM `RolePermission`) = 8,
  'PASS',
  'FAIL'
) AS phase1_seed_rows_absent;

SELECT IF(
  (SELECT COUNT(*) FROM `RolePermission` rp
   JOIN `Role` r ON r.`id` = rp.`roleId`
   WHERE r.`key` = 'admin' AND r.`isSystem` = false) = 1
  AND (SELECT COUNT(*) FROM `RolePermission` rp
       JOIN `Role` r ON r.`id` = rp.`roleId`
       WHERE r.`key` IN ('manager', 'employee') AND r.`isSystem` = false) = 2,
  'PASS',
  'FAIL'
) AS custom_role_configuration_restored;
