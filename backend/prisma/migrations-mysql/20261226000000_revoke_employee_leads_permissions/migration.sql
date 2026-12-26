-- Corrective ordered migration: align system 'employee' role permissions with rbac-catalog.ts
-- Earlier migrations (20261217153000_rbac_team_hierarchy and 20261224000000_complete_crm_modules)
-- granted leads.* permissions to the 'employee' system role. The intended PEL policy restricts
-- Leads & Enquiries access to Administrators and Managers (or custom roles granted explicitly).
-- Historical migrations are intentionally left unmodified.
-- Do NOT run directly against production without a verified database backup.

DELETE rp
FROM `RolePermission` rp
INNER JOIN `Role` r ON r.`id` = rp.`roleId`
INNER JOIN `Permission` p ON p.`id` = rp.`permissionId`
WHERE r.`key` = 'employee'
  AND r.`isSystem` = true
  AND p.`key` LIKE 'leads.%';
