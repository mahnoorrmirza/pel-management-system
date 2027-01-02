export interface PermissionDefinition {
  key: string;
  name: string;
  description: string;
  category:
    | "dashboard"
    | "employees"
    | "roles"
    | "students"
    | "leads"
    | "applications"
    | "documents"
    | "tasks"
    | "reports"
    | "activity"
    | "settings";
}

export const SYSTEM_ROLE_KEYS = {
  ADMIN: "admin",
  MANAGER: "manager",
  EMPLOYEE: "employee",
} as const;

export type SystemRoleKey =
  (typeof SYSTEM_ROLE_KEYS)[keyof typeof SYSTEM_ROLE_KEYS];

export const PERMISSION_CATALOG: readonly PermissionDefinition[] = [
  // Dashboard
  {
    key: "dashboard.view.org",
    name: "View organization dashboard",
    description: "View organization-wide dashboard metrics and activity.",
    category: "dashboard",
  },
  {
    key: "dashboard.view.team",
    name: "View team dashboard",
    description: "View team-scoped dashboard metrics and activity.",
    category: "dashboard",
  },
  {
    key: "dashboard.view.self",
    name: "View personal dashboard",
    description: "View dashboard metrics and activity for assigned records.",
    category: "dashboard",
  },

  // Employees & Team
  {
    key: "employees.view",
    name: "View employees",
    description: "Access the employee module within permitted scope.",
    category: "employees",
  },
  {
    key: "employees.view.all",
    name: "View all employees",
    description: "View all employee accounts across the organization.",
    category: "employees",
  },
  {
    key: "employees.view.team",
    name: "View team employees",
    description: "View employees in your reporting hierarchy.",
    category: "employees",
  },
  {
    key: "employees.manage",
    name: "Manage employees",
    description:
      "Create invited employee accounts, update profiles, and activate or deactivate non-admin accounts.",
    category: "employees",
  },
  {
    key: "employees.assign_manager",
    name: "Assign employee managers",
    description: "Assign or change an employee's reporting manager.",
    category: "employees",
  },

  // Roles & Permissions
  {
    key: "roles.view",
    name: "View roles and permissions",
    description: "View roles and permission assignments in the organization.",
    category: "roles",
  },
  {
    key: "roles.manage",
    name: "Manage roles and permissions",
    description:
      "Create custom roles, configure permissions, and assign roles to employees.",
    category: "roles",
  },

  // Students
  {
    key: "students.view",
    name: "View students",
    description: "Access student records within permitted scope.",
    category: "students",
  },
  {
    key: "students.view.all",
    name: "View all students",
    description: "View every student record in the organization.",
    category: "students",
  },
  {
    key: "students.view.team",
    name: "View team students",
    description: "View students assigned to you or your reporting team.",
    category: "students",
  },
  {
    key: "students.view.assigned",
    name: "View assigned students",
    description: "View students assigned directly to your account.",
    category: "students",
  },
  {
    key: "students.view.created",
    name: "View created students",
    description: "View students you created.",
    category: "students",
  },
  {
    key: "students.create",
    name: "Create students",
    description: "Register new student records.",
    category: "students",
  },
  {
    key: "students.manage",
    name: "Manage students",
    description: "Create and update permitted student records.",
    category: "students",
  },
  {
    key: "students.update.all",
    name: "Update all students",
    description: "Update any student record in the organization.",
    category: "students",
  },
  {
    key: "students.update.team",
    name: "Update team students",
    description: "Update students assigned to you or your team.",
    category: "students",
  },
  {
    key: "students.update.assigned",
    name: "Update assigned students",
    description: "Update students assigned directly to your account.",
    category: "students",
  },
  {
    key: "students.update.created",
    name: "Update created students",
    description: "Update students you created.",
    category: "students",
  },
  {
    key: "students.assign",
    name: "Assign students",
    description: "Assign or reassign students within permitted team scope.",
    category: "students",
  },

  // Leads & Enquiries
  {
    key: "leads.view",
    name: "View leads",
    description: "Access leads and enquiries within permitted scope.",
    category: "leads",
  },
  {
    key: "leads.view.all",
    name: "View all leads",
    description: "View all leads and enquiries in the organization.",
    category: "leads",
  },
  {
    key: "leads.view.team",
    name: "View team leads",
    description: "View leads assigned to you or your reporting team.",
    category: "leads",
  },
  {
    key: "leads.view.assigned",
    name: "View assigned leads",
    description: "View leads assigned directly to your account.",
    category: "leads",
  },
  {
    key: "leads.view.created",
    name: "View created leads",
    description: "View leads and enquiries you created.",
    category: "leads",
  },
  {
    key: "leads.manage",
    name: "Manage leads",
    description: "Create and update permitted leads and follow-ups.",
    category: "leads",
  },
  {
    key: "leads.update.all",
    name: "Update all leads",
    description: "Update any lead in the organization.",
    category: "leads",
  },
  {
    key: "leads.update.team",
    name: "Update team leads",
    description: "Update leads for your reporting team.",
    category: "leads",
  },
  {
    key: "leads.update.assigned",
    name: "Update assigned leads",
    description: "Update leads assigned directly to you.",
    category: "leads",
  },
  {
    key: "leads.update.created",
    name: "Update created leads",
    description: "Update leads you created.",
    category: "leads",
  },
  {
    key: "leads.assign",
    name: "Assign leads",
    description: "Assign or reassign leads within permitted scope.",
    category: "leads",
  },
  {
    key: "leads.convert",
    name: "Convert leads to students",
    description: "Convert qualified leads into student records.",
    category: "leads",
  },

  // Applications
  {
    key: "applications.view",
    name: "View applications",
    description: "Access university applications within permitted scope.",
    category: "applications",
  },
  {
    key: "applications.view.all",
    name: "View all applications",
    description: "View all applications in the organization.",
    category: "applications",
  },
  {
    key: "applications.view.team",
    name: "View team applications",
    description: "View applications for your reporting team.",
    category: "applications",
  },
  {
    key: "applications.view.assigned",
    name: "View assigned applications",
    description: "View applications assigned directly to your account.",
    category: "applications",
  },
  {
    key: "applications.view.created",
    name: "View created applications",
    description: "View applications you created.",
    category: "applications",
  },
  {
    key: "applications.manage",
    name: "Manage applications",
    description: "Create and update permitted application progress.",
    category: "applications",
  },
  {
    key: "applications.update.all",
    name: "Update all applications",
    description: "Update any application in the organization.",
    category: "applications",
  },
  {
    key: "applications.update.team",
    name: "Update team applications",
    description: "Update applications for your reporting team.",
    category: "applications",
  },
  {
    key: "applications.update.assigned",
    name: "Update assigned applications",
    description: "Update applications assigned directly to you.",
    category: "applications",
  },
  {
    key: "applications.update.created",
    name: "Update created applications",
    description: "Update applications you created.",
    category: "applications",
  },
  {
    key: "applications.assign",
    name: "Assign applications",
    description: "Assign applications within permitted scope.",
    category: "applications",
  },

  // Documents
  {
    key: "documents.view",
    name: "View documents",
    description: "View and download documents for permitted student records.",
    category: "documents",
  },
  {
    key: "documents.upload",
    name: "Upload documents",
    description: "Upload documents for permitted student records.",
    category: "documents",
  },
  {
    key: "documents.review",
    name: "Review documents",
    description: "Approve, reject, or review uploaded documents.",
    category: "documents",
  },
  {
    key: "documents.delete",
    name: "Delete documents",
    description: "Delete uploaded student or application documents.",
    category: "documents",
  },

  // Tasks & Follow-ups
  {
    key: "tasks.view",
    name: "View tasks",
    description: "View tasks and follow-ups within permitted scope.",
    category: "tasks",
  },
  {
    key: "tasks.view.all",
    name: "View all tasks",
    description: "View all tasks across the organization.",
    category: "tasks",
  },
  {
    key: "tasks.view.team",
    name: "View team tasks",
    description: "View tasks assigned to you or your reporting team.",
    category: "tasks",
  },
  {
    key: "tasks.view.assigned",
    name: "View assigned tasks",
    description: "View tasks assigned directly to your account.",
    category: "tasks",
  },
  {
    key: "tasks.view.created",
    name: "View created tasks",
    description: "View tasks you created.",
    category: "tasks",
  },
  {
    key: "tasks.manage",
    name: "Manage tasks",
    description: "Create and update permitted tasks and follow-ups.",
    category: "tasks",
  },
  {
    key: "tasks.update.all",
    name: "Update all tasks",
    description: "Update any task in the organization.",
    category: "tasks",
  },
  {
    key: "tasks.update.team",
    name: "Update team tasks",
    description: "Update tasks for your reporting team.",
    category: "tasks",
  },
  {
    key: "tasks.update.assigned",
    name: "Update assigned tasks",
    description: "Update tasks assigned directly to you.",
    category: "tasks",
  },
  {
    key: "tasks.update.created",
    name: "Update created tasks",
    description: "Update tasks you created.",
    category: "tasks",
  },
  {
    key: "tasks.assign",
    name: "Assign tasks",
    description: "Assign tasks to team members.",
    category: "tasks",
  },

  // Reports & Activity
  {
    key: "reports.view.all",
    name: "View organization reports",
    description: "Access organization-wide analytics and reports.",
    category: "reports",
  },
  {
    key: "reports.view.team",
    name: "View team reports",
    description: "Access team-scoped analytics and reports.",
    category: "reports",
  },
  {
    key: "activity.view.all",
    name: "View all activity",
    description: "View organization-wide activity logs.",
    category: "activity",
  },
  {
    key: "activity.view.team",
    name: "View team activity",
    description: "View activity for your reporting team.",
    category: "activity",
  },
  {
    key: "activity.view.self",
    name: "View own activity",
    description: "View activity for your assigned records.",
    category: "activity",
  },

  // Settings
  {
    key: "settings.options.manage",
    name: "Manage system options",
    description:
      "Add, edit, and deactivate countries, universities, programs, and dropdown options.",
    category: "settings",
  },
  {
    key: "settings.fields.manage",
    name: "Manage custom student fields",
    description: "Create, update, and deactivate custom student fields.",
    category: "settings",
  },
  {
    key: "settings.org.manage",
    name: "Manage organization settings",
    description: "Update organization profile and workspace configuration.",
    category: "settings",
  },
] as const;

export const SYSTEM_ROLE_DEFINITIONS: readonly {
  key: SystemRoleKey;
  name: string;
  description: string;
  permissionKeys: readonly string[];
}[] = [
  {
    key: SYSTEM_ROLE_KEYS.ADMIN,
    name: "Administrator",
    description: "Full organization administrator access.",
    permissionKeys: PERMISSION_CATALOG.map((permission) => permission.key),
  },
  {
    key: SYSTEM_ROLE_KEYS.MANAGER,
    name: "Manager",
    description:
      "Team manager with access to reporting team records, team reports, and task/lead assignment.",
    permissionKeys: [
      "dashboard.view.team",
      "employees.view",
      "employees.view.team",
      "roles.view",
      "students.view",
      "students.view.team",
      "students.create",
      "students.manage",
      "students.update.team",
      "students.assign",
      "leads.view",
      "leads.view.team",
      "leads.manage",
      "leads.update.team",
      "leads.assign",
      "leads.convert",
      "applications.view",
      "applications.view.team",
      "applications.manage",
      "applications.update.team",
      "applications.assign",
      "documents.view",
      "documents.upload",
      "documents.review",
      "tasks.view",
      "tasks.view.team",
      "tasks.manage",
      "tasks.update.team",
      "tasks.assign",
      "reports.view.team",
      "activity.view.team",
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.EMPLOYEE,
    name: "Employee",
    description:
      "Counsellor or staff member with access restricted to assigned students, applications, documents, and tasks.",
    permissionKeys: [
      "dashboard.view.self",
      "students.view",
      "students.view.assigned",
      "students.create",
      "students.manage",
      "students.update.assigned",
      "applications.view",
      "applications.view.assigned",
      "applications.manage",
      "applications.update.assigned",
      "documents.view",
      "documents.upload",
      "tasks.view",
      "tasks.view.assigned",
      "tasks.manage",
      "tasks.update.assigned",
      "activity.view.self",
      "settings.options.manage",
      "settings.fields.manage",
    ],
  },
];

export function isSystemRoleKey(key: string): key is SystemRoleKey {
  return (
    key === SYSTEM_ROLE_KEYS.ADMIN ||
    key === SYSTEM_ROLE_KEYS.MANAGER ||
    key === SYSTEM_ROLE_KEYS.EMPLOYEE
  );
}

export const EMPLOYEE_FORBIDDEN_PERMISSIONS: readonly string[] = [
  "employees.manage",
  "employees.assign_manager",
  "roles.manage",
  "settings.org.manage",
];

export const EMPLOYEE_OPERATIONAL_SETTINGS_PERMISSIONS: readonly string[] = [
  "settings.options.manage",
  "settings.fields.manage",
];

export function isEmployeeOnlyRoles(
  roles: readonly { key: string }[],
): boolean {
  return (
    roles.length > 0 &&
    roles.every((role) => role.key === SYSTEM_ROLE_KEYS.EMPLOYEE)
  );
}

export function stripForbiddenEmployeePermissions(
  roles: readonly { key: string }[],
  permissions: readonly string[],
): string[] {
  if (!isEmployeeOnlyRoles(roles)) {
    return [...permissions];
  }
  const forbidden = new Set(EMPLOYEE_FORBIDDEN_PERMISSIONS);
  return permissions.filter((key) => !forbidden.has(key));
}

export function applyEmployeePermissionPolicy(
  roles: readonly { key: string }[],
  permissions: readonly string[],
): string[] {
  const sanitized = stripForbiddenEmployeePermissions(roles, permissions);
  if (!isEmployeeOnlyRoles(roles)) {
    return sanitized;
  }
  return [
    ...new Set([...sanitized, ...EMPLOYEE_OPERATIONAL_SETTINGS_PERMISSIONS]),
  ];
}

