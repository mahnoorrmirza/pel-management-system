-- Representative pre-migration data for disposable testing.

INSERT INTO `Organization` (`id`, `name`, `slug`, `status`, `createdAt`, `updatedAt`)
VALUES
('11111111-1111-4111-8111-111111111111', 'Org One', 'org-one', 'ACTIVE', NOW(3), NOW(3)),
('22222222-2222-4222-8222-222222222222', 'Org Two', 'org-two', 'ACTIVE', NOW(3), NOW(3)),
('33333333-3333-4333-8333-333333333333', 'Org Three', 'org-three', 'ACTIVE', NOW(3), NOW(3));

INSERT INTO `User` (`id`, `organizationId`, `email`, `passwordHash`, `firstName`, `lastName`, `status`, `createdAt`, `updatedAt`)
VALUES
('10000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'admin-one@example.test', 'existing-admin-hash', 'Admin', 'One', 'ACTIVE', NOW(3), NOW(3)),
('10000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'manager-one@example.test', 'existing-manager-hash', 'Manager', 'One', 'ACTIVE', NOW(3), NOW(3)),
('10000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'employee-one@example.test', 'existing-employee-hash', 'Employee', 'One', 'ACTIVE', NOW(3), NOW(3)),
('20000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'admin-two@example.test', 'existing-admin-hash', 'Admin', 'Two', 'ACTIVE', NOW(3), NOW(3)),
('30000000-0000-4000-8000-000000000001', '33333333-3333-4333-8333-333333333333', 'admin-three@example.test', 'existing-admin-hash', 'Admin', 'Three', 'ACTIVE', NOW(3), NOW(3));

INSERT INTO `Student` (
  `id`, `organizationId`, `reference`, `fullName`, `email`, `phone`,
  `dateOfBirth`, `city`, `educationLevel`, `previousQualification`,
  `academicScore`, `intendedDestination`, `intendedDegree`,
  `preferredSubject`, `assignedEmployeeId`, `status`, `createdAt`, `updatedAt`
)
VALUES (
  '40000000-0000-4000-8000-000000000001',
  '11111111-1111-4111-8111-111111111111',
  'PEL-TEST-0001',
  'Existing Student',
  'student@example.test',
  '0000000000',
  '2002-01-01',
  'Test City',
  'Bachelor',
  'Existing qualification',
  '3.5',
  'United Kingdom',
  'Masters',
  'Test subject',
  '10000000-0000-4000-8000-000000000003',
  'New enquiry',
  NOW(3),
  NOW(3)
);

INSERT INTO `Permission` (`id`, `key`, `name`, `description`, `createdAt`, `updatedAt`)
VALUES
('50000000-0000-4000-8000-000000000001', 'students.view', 'Existing custom students.view name', 'Existing custom description', NOW(3), NOW(3)),
('50000000-0000-4000-8000-000000000002', 'custom.permission', 'Existing custom permission', 'Must remain unchanged', NOW(3), NOW(3));

INSERT INTO `Role` (`id`, `organizationId`, `name`, `key`, `description`, `isSystem`, `createdAt`, `updatedAt`)
VALUES
('60000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Administrator', 'admin', 'Existing system admin', true, NOW(3), NOW(3)),
('60000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'Custom Manager', 'manager', 'Custom role with reserved key', false, NOW(3), NOW(3)),
('60000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'Custom Employee', 'employee', 'Custom role with reserved key', false, NOW(3), NOW(3)),
('60000000-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', 'Custom Role', 'custom', 'Existing custom configuration', false, NOW(3), NOW(3)),
('60000000-0000-4000-8000-000000000005', '22222222-2222-4222-8222-222222222222', 'Administrator', 'admin', 'Existing system admin', true, NOW(3), NOW(3)),
('60000000-0000-4000-8000-000000000006', '22222222-2222-4222-8222-222222222222', 'Manager', 'manager', 'Existing system manager', true, NOW(3), NOW(3)),
('60000000-0000-4000-8000-000000000007', '22222222-2222-4222-8222-222222222222', 'Employee', 'employee', 'Existing system employee', true, NOW(3), NOW(3)),
('60000000-0000-4000-8000-000000000008', '33333333-3333-4333-8333-333333333333', 'Custom Admin', 'admin', 'Custom role with reserved key', false, NOW(3), NOW(3));

INSERT INTO `UserRole` (`id`, `organizationId`, `userId`, `roleId`, `createdAt`)
VALUES
('70000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', '10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', NOW(3)),
('70000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', '10000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000002', NOW(3)),
('70000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', '10000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000003', NOW(3)),
('70000000-0000-4000-8000-000000000004', '22222222-2222-4222-8222-222222222222', '20000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000005', NOW(3)),
('70000000-0000-4000-8000-000000000005', '33333333-3333-4333-8333-333333333333', '30000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000008', NOW(3));

INSERT INTO `RolePermission` (`id`, `roleId`, `permissionId`, `createdAt`)
VALUES
('80000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', NOW(3)),
('80000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000002', NOW(3)),
('80000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000002', NOW(3)),
('80000000-0000-4000-8000-000000000004', '60000000-0000-4000-8000-000000000004', '50000000-0000-4000-8000-000000000002', NOW(3)),
('80000000-0000-4000-8000-000000000005', '60000000-0000-4000-8000-000000000005', '50000000-0000-4000-8000-000000000001', NOW(3)),
('80000000-0000-4000-8000-000000000006', '60000000-0000-4000-8000-000000000006', '50000000-0000-4000-8000-000000000002', NOW(3)),
('80000000-0000-4000-8000-000000000007', '60000000-0000-4000-8000-000000000007', '50000000-0000-4000-8000-000000000002', NOW(3)),
('80000000-0000-4000-8000-000000000008', '60000000-0000-4000-8000-000000000008', '50000000-0000-4000-8000-000000000002', NOW(3));
