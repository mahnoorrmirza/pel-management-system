export type EmployeeRole = 'Admin' | 'Manager' | 'Employee'

export type EmployeeAccountStatus = 'Active' | 'Inactive'

export type Employee = {
  id: string
  fullName: string
  email: string
  phone: string
  jobTitle: string
  department: string
  joiningDate: string
  role: EmployeeRole
  status: EmployeeAccountStatus
}

export type EmployeeFormValues = Omit<Employee, 'id'>

export type PermissionKey =
  | 'viewStudents'
  | 'addStudents'
  | 'editStudents'
  | 'deleteStudents'
  | 'manageLeads'
  | 'manageApplications'
  | 'manageDocuments'
  | 'manageTasks'
  | 'manageEmployees'
  | 'viewReports'
  | 'manageSystemSettings'

export type RolePermissions = Record<
  EmployeeRole,
  Record<PermissionKey, boolean>
>

export type EmployeeStore = {
  employees: Employee[]
  rolePermissions: RolePermissions
}
