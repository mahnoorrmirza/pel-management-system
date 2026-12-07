import type {
  Employee,
  EmployeeAccountStatus,
  EmployeeRole,
  EmployeeStore,
  PermissionKey,
  RolePermissions,
} from './types'

export const EMPLOYEE_STORAGE_KEY = 'pak-euro-links-employees'

export const employeeRoles: EmployeeRole[] = ['Admin', 'Manager', 'Employee']

export const employeeAccountStatuses: EmployeeAccountStatus[] = [
  'Active',
  'Inactive',
]

export const employeeDepartments = [
  'Admissions',
  'Student Counselling',
  'Visa & Compliance',
  'Operations',
  'Management',
  'Marketing',
  'Other',
]

export const employeePermissions: { key: PermissionKey; label: string }[] = [
  { key: 'viewStudents', label: 'View students' },
  { key: 'addStudents', label: 'Add students' },
  { key: 'editStudents', label: 'Edit students' },
  { key: 'deleteStudents', label: 'Delete students' },
  { key: 'manageLeads', label: 'Manage leads' },
  { key: 'manageApplications', label: 'Manage applications' },
  { key: 'manageDocuments', label: 'Manage documents' },
  { key: 'manageTasks', label: 'Manage tasks' },
  { key: 'manageEmployees', label: 'Manage employees' },
  { key: 'viewReports', label: 'View reports' },
  { key: 'manageSystemSettings', label: 'Manage system settings' },
]

const permissionKeys = employeePermissions.map(({ key }) => key)

const makePermissions = (enabled: PermissionKey[]): Record<PermissionKey, boolean> =>
  Object.fromEntries(
    permissionKeys.map((key) => [key, enabled.includes(key)]),
  ) as Record<PermissionKey, boolean>

export const defaultRolePermissions: RolePermissions = {
  Admin: makePermissions(permissionKeys),
  Manager: makePermissions([
    'viewStudents',
    'addStudents',
    'editStudents',
    'manageLeads',
    'manageApplications',
    'manageDocuments',
    'manageTasks',
    'viewReports',
  ]),
  Employee: makePermissions([
    'viewStudents',
    'addStudents',
    'manageLeads',
    'manageApplications',
    'manageDocuments',
    'manageTasks',
  ]),
}

export const sampleEmployees: Employee[] = [
  {
    id: 'PEL-EMP-2026-0001',
    fullName: 'Amina Rahman',
    email: 'amina.rahman@example.test',
    phone: 'Not provided (sample)',
    jobTitle: 'Operations Manager',
    department: 'Management',
    joiningDate: '2022-03-14',
    role: 'Admin',
    status: 'Active',
  },
  {
    id: 'PEL-EMP-2026-0002',
    fullName: 'Sara Ahmed',
    email: 'sara.ahmed@example.test',
    phone: 'Not provided (sample)',
    jobTitle: 'Senior Education Counsellor',
    department: 'Student Counselling',
    joiningDate: '2022-08-01',
    role: 'Manager',
    status: 'Active',
  },
  {
    id: 'PEL-EMP-2026-0003',
    fullName: 'Usman Raza',
    email: 'usman.raza@example.test',
    phone: 'Not provided (sample)',
    jobTitle: 'Admissions Officer',
    department: 'Admissions',
    joiningDate: '2023-02-20',
    role: 'Employee',
    status: 'Active',
  },
  {
    id: 'PEL-EMP-2026-0004',
    fullName: 'Mariam Khalid',
    email: 'mariam.khalid@example.test',
    phone: 'Not provided (sample)',
    jobTitle: 'Visa Documentation Officer',
    department: 'Visa & Compliance',
    joiningDate: '2023-06-05',
    role: 'Employee',
    status: 'Active',
  },
  {
    id: 'PEL-EMP-2026-0005',
    fullName: 'Fatima Noor',
    email: 'fatima.noor@example.test',
    phone: 'Not provided (sample)',
    jobTitle: 'Student Support Officer',
    department: 'Operations',
    joiningDate: '2024-01-15',
    role: 'Employee',
    status: 'Active',
  },
]

export const sampleEmployeeStore: EmployeeStore = {
  employees: sampleEmployees,
  rolePermissions: defaultRolePermissions,
}

export function isEmployeeRole(value: unknown): value is EmployeeRole {
  return employeeRoles.includes(value as EmployeeRole)
}

function isEmployee(value: unknown): value is Employee {
  if (!value || typeof value !== 'object') return false
  const employee = value as Record<string, unknown>
  return (
    typeof employee.id === 'string' &&
    typeof employee.fullName === 'string' &&
    typeof employee.email === 'string' &&
    typeof employee.phone === 'string' &&
    typeof employee.jobTitle === 'string' &&
    typeof employee.department === 'string' &&
    typeof employee.joiningDate === 'string' &&
    isEmployeeRole(employee.role) &&
    employeeAccountStatuses.includes(employee.status as EmployeeAccountStatus)
  )
}

function isRolePermissions(value: unknown): value is RolePermissions {
  if (!value || typeof value !== 'object') return false
  return employeeRoles.every((role) => {
    const permissions = (value as Record<string, unknown>)[role]
    return (
      Boolean(permissions) &&
      typeof permissions === 'object' &&
      permissionKeys.every(
        (key) =>
          typeof (permissions as Record<string, unknown>)[key] === 'boolean',
      )
    )
  })
}

export function isEmployeeStore(value: unknown): value is EmployeeStore {
  if (!value || typeof value !== 'object') return false
  const store = value as Record<string, unknown>
  return (
    Array.isArray(store.employees) &&
    store.employees.every(isEmployee) &&
    isRolePermissions(store.rolePermissions)
  )
}

export function loadEmployeeStore(): { store: EmployeeStore; error: string | null } {
  try {
    const serialized = window.localStorage.getItem(EMPLOYEE_STORAGE_KEY)
    if (!serialized) return { store: sampleEmployeeStore, error: null }

    const parsed: unknown = JSON.parse(serialized)
    if (!isEmployeeStore(parsed)) {
      return {
        store: sampleEmployeeStore,
        error: 'Saved employee demo data is invalid. Sample data is shown instead.',
      }
    }

    return { store: parsed, error: null }
  } catch {
    return {
      store: sampleEmployeeStore,
      error: 'Employee demo data could not be read from localStorage.',
    }
  }
}

export function persistEmployeeStore(store: EmployeeStore): string | null {
  try {
    window.localStorage.setItem(EMPLOYEE_STORAGE_KEY, JSON.stringify(store))
    return null
  } catch {
    return 'Employee changes could not be saved to localStorage.'
  }
}

export function getEmployeeDirectory(): Employee[] {
  return loadEmployeeStore().store.employees
}

export function getAssignableEmployeeNames(preserveName = ''): string[] {
  const employees = getEmployeeDirectory()
  const names = employees
    .filter((employee) => employee.status === 'Active')
    .map((employee) => employee.fullName)

  if (preserveName && !names.includes(preserveName)) {
    const previousEmployee = employees.find(
      (employee) => employee.fullName === preserveName,
    )
    if (previousEmployee) names.push(previousEmployee.fullName)
  }

  return names.sort((first, second) => first.localeCompare(second))
}

export function getEmployeeNames(): string[] {
  return getEmployeeDirectory()
    .map((employee) => employee.fullName)
    .sort((first, second) => first.localeCompare(second))
}
