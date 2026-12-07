import { useMemo, useState } from 'react'
import {
  APPLICATION_STORAGE_KEY,
  isApplicationRecord,
  sampleApplications,
} from '../applications/applicationData'
import type { ApplicationRecord } from '../applications/types'
import {
  DOCUMENT_STORAGE_KEY,
  isDocumentRecord,
  sampleDocuments,
} from '../documents/documentData'
import type { StudentDocument } from '../documents/types'
import {
  isLeadRecord,
  LEAD_STORAGE_KEY,
  sampleLeads,
} from '../leads/leadData'
import type { Lead } from '../leads/types'
import {
  isStudentRecord,
  sampleStudents,
  STUDENT_STORAGE_KEY,
} from '../students/studentData'
import type { Student } from '../students/types'
import {
  isTaskStore,
  sampleTaskStore,
  TASK_STORAGE_KEY,
} from '../tasks/taskData'
import type { FollowUpRecord, TaskRecord } from '../tasks/types'
import EmployeeForm from './EmployeeForm'
import EmployeeProfile from './EmployeeProfile'
import EmployeeTable from './EmployeeTable'
import {
  EMPLOYEE_STORAGE_KEY,
  employeeDepartments,
  employeeRoles,
  loadEmployeeStore,
  persistEmployeeStore,
} from './employeeData'
import RolePermissionsPanel from './RolePermissionsPanel'
import { dispatchDemoDataUpdated } from '../settings/systemSettingsData'
import type {
  Employee,
  EmployeeAccountStatus,
  EmployeeFormValues,
  EmployeeRole,
  EmployeeStore,
  PermissionKey,
} from './types'
import './Employees.css'

type EmployeeManagementProps = {
  searchQuery: string
  onSearchQueryChange: (value: string) => void
  recordToOpen?: { id: string; token: number } | null
}

type EmployeeView = 'directory' | 'permissions'

type RelatedRecords = {
  students: Student[]
  leads: Lead[]
  applications: ApplicationRecord[]
  documents: StudentDocument[]
  tasks: TaskRecord[]
  followUps: FollowUpRecord[]
  errors: string[]
}

type ArrayLoadResult<T> = {
  records: T[]
  error: string | null
}

function readArray<T>(
  storageKey: string,
  fallback: T[],
  isRecord: (value: unknown) => value is T,
  label: string,
): ArrayLoadResult<T> {
  try {
    const stored = window.localStorage.getItem(storageKey)
    if (stored === null) return { records: fallback, error: null }
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed) || !parsed.every(isRecord)) {
      return {
        records: fallback,
        error: `Saved ${label} are invalid. Included fictional sample records are used for this profile.`,
      }
    }
    return { records: parsed, error: null }
  } catch {
    return {
      records: fallback,
      error: `Saved ${label} could not be read. Included fictional sample records are used for this profile.`,
    }
  }
}

function loadRelatedRecords(): RelatedRecords {
  const students = readArray(
    STUDENT_STORAGE_KEY,
    sampleStudents,
    isStudentRecord,
    'student records',
  )
  const leads = readArray(LEAD_STORAGE_KEY, sampleLeads, isLeadRecord, 'lead records')
  const applications = readArray(
    APPLICATION_STORAGE_KEY,
    sampleApplications,
    isApplicationRecord,
    'application records',
  )
  const documents = readArray(
    DOCUMENT_STORAGE_KEY,
    sampleDocuments,
    isDocumentRecord,
    'document records',
  )
  let tasks = sampleTaskStore.tasks
  let followUps = sampleTaskStore.followUps
  let taskError: string | null = null
  try {
    const stored = window.localStorage.getItem(TASK_STORAGE_KEY)
    if (stored !== null) {
      const parsed: unknown = JSON.parse(stored)
      if (isTaskStore(parsed)) {
        tasks = parsed.tasks
        followUps = parsed.followUps
      } else {
        taskError = 'Saved task records are invalid. Included fictional task records are used for this profile.'
      }
    }
  } catch {
    taskError = 'Saved task records could not be read. Included fictional task records are used for this profile.'
  }

  return {
    students: students.records,
    leads: leads.records,
    applications: applications.records,
    documents: documents.records,
    tasks,
    followUps,
    errors: [
      students.error,
      leads.error,
      applications.error,
      documents.error,
      taskError,
    ].filter((error): error is string => Boolean(error)),
  }
}

function createEmployeeId(employees: Employee[]) {
  const prefix = 'PEL-EMP-2026-'
  const maxSequence = employees.reduce((max, employee) => {
    if (!employee.id.startsWith(prefix)) return max
    const sequence = Number(employee.id.slice(prefix.length))
    return Number.isFinite(sequence) ? Math.max(max, sequence) : max
  }, 0)
  return `${prefix}${String(maxSequence + 1).padStart(4, '0')}`
}

function toFormValues(employee: Employee): EmployeeFormValues {
  return {
    fullName: employee.fullName,
    email: employee.email,
    phone: employee.phone,
    jobTitle: employee.jobTitle,
    department: employee.department,
    joiningDate: employee.joiningDate,
    role: employee.role,
    status: employee.status,
  }
}

function EmployeeManagement({
  searchQuery,
  onSearchQueryChange,
  recordToOpen,
}: EmployeeManagementProps) {
  const [loaded] = useState(loadEmployeeStore)
  const [related, setRelated] = useState(loadRelatedRecords)
  const [store, setStore] = useState(loaded.store)
  const [storageError, setStorageError] = useState(loaded.error)
  const [activeView, setActiveView] = useState<EmployeeView>('directory')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(
    recordToOpen?.id ?? null,
  )
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState('')

  const filteredEmployees = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return store.employees
      .filter((employee) => {
        const matchesSearch =
          !query ||
          employee.fullName.toLowerCase().includes(query) ||
          employee.id.toLowerCase().includes(query) ||
          employee.email.toLowerCase().includes(query)
        const matchesDepartment =
          !departmentFilter || employee.department === departmentFilter
        const matchesRole = !roleFilter || employee.role === roleFilter
        const matchesStatus = !statusFilter || employee.status === statusFilter
        return matchesSearch && matchesDepartment && matchesRole && matchesStatus
      })
      .sort((first, second) => first.fullName.localeCompare(second.fullName))
  }, [departmentFilter, roleFilter, searchQuery, statusFilter, store.employees])

  const selectedEmployee = store.employees.find(
    (employee) => employee.id === selectedEmployeeId,
  )
  const editingEmployee = editingEmployeeId
    ? store.employees.find((employee) => employee.id === editingEmployeeId)
    : undefined
  const activeCount = store.employees.filter((employee) => employee.status === 'Active').length
  const adminCount = store.employees.filter(
    (employee) => employee.status === 'Active' && employee.role === 'Admin',
  ).length
  const managerCount = store.employees.filter((employee) => employee.role === 'Manager').length
  const combinedStorageError = [
    storageError,
    ...related.errors,
  ].filter(Boolean).join(' ')

  function persistStore(updatedStore: EmployeeStore) {
    setStore(updatedStore)
    const error = persistEmployeeStore(updatedStore)
    if (!error) dispatchDemoDataUpdated()
    setStorageError(error)
    return !error
  }

  function persistEmployeeRename(
    updatedStore: EmployeeStore,
    oldName: string,
    newName: string,
  ) {
    if (combinedStorageError) {
      const message =
        'The employee name was not changed because one or more related demo records could not be validated. Resolve the storage warning and try again.'
      setStorageError(message)
      return false
    }

    const updatedRelated: RelatedRecords = {
      ...related,
      students: related.students.map((student) => ({
        ...student,
        assignedEmployee:
          student.assignedEmployee === oldName ? newName : student.assignedEmployee,
        activity: student.activity.map((entry) => ({
          ...entry,
          actor: entry.actor === oldName ? newName : entry.actor,
        })),
      })),
      leads: related.leads.map((lead) => ({
        ...lead,
        assignedEmployee:
          lead.assignedEmployee === oldName ? newName : lead.assignedEmployee,
        contactHistory: lead.contactHistory.map((entry) => ({
          ...entry,
          employee: entry.employee === oldName ? newName : entry.employee,
        })),
        conversion: lead.conversion
          ? {
              ...lead.conversion,
              convertedBy:
                lead.conversion.convertedBy === oldName
                  ? newName
                  : lead.conversion.convertedBy,
            }
          : undefined,
      })),
      applications: related.applications.map((application) => ({
        ...application,
        assignedEmployee:
          application.assignedEmployee === oldName
            ? newName
            : application.assignedEmployee,
        statusHistory: application.statusHistory.map((entry) => ({
          ...entry,
          changedBy: entry.changedBy === oldName ? newName : entry.changedBy,
        })),
        updates: application.updates.map((entry) => ({
          ...entry,
          createdBy: entry.createdBy === oldName ? newName : entry.createdBy,
        })),
      })),
      documents: related.documents.map((document) => ({
        ...document,
        uploadedBy:
          document.uploadedBy === oldName ? newName : document.uploadedBy,
        statusHistory: document.statusHistory.map((entry) => ({
          ...entry,
          changedBy: entry.changedBy === oldName ? newName : entry.changedBy,
        })),
        reviewNotes: document.reviewNotes.map((entry) => ({
          ...entry,
          createdBy: entry.createdBy === oldName ? newName : entry.createdBy,
        })),
      })),
      tasks: related.tasks.map((task) => ({
        ...task,
        assignedEmployee:
          task.assignedEmployee === oldName ? newName : task.assignedEmployee,
        statusHistory: task.statusHistory.map((entry) => ({
          ...entry,
          changedBy: entry.changedBy === oldName ? newName : entry.changedBy,
        })),
      })),
      followUps: related.followUps.map((followUp) => ({
        ...followUp,
        employee: followUp.employee === oldName ? newName : followUp.employee,
      })),
    }

    const writes: Array<[string, string]> = [
      [STUDENT_STORAGE_KEY, JSON.stringify(updatedRelated.students)],
      [LEAD_STORAGE_KEY, JSON.stringify(updatedRelated.leads)],
      [APPLICATION_STORAGE_KEY, JSON.stringify(updatedRelated.applications)],
      [DOCUMENT_STORAGE_KEY, JSON.stringify(updatedRelated.documents)],
      [
        TASK_STORAGE_KEY,
        JSON.stringify({
          tasks: updatedRelated.tasks,
          followUps: updatedRelated.followUps,
        }),
      ],
      [EMPLOYEE_STORAGE_KEY, JSON.stringify(updatedStore)],
    ]
    const previousValues = new Map<string, string | null>()

    try {
      for (const [key] of writes) {
        previousValues.set(key, window.localStorage.getItem(key))
      }
      for (const [key, value] of writes) {
        window.localStorage.setItem(key, value)
      }
      dispatchDemoDataUpdated()
    } catch (error) {
      const rollbackErrors: string[] = []
      for (const [key, previousValue] of previousValues) {
        try {
          if (previousValue === null) window.localStorage.removeItem(key)
          else window.localStorage.setItem(key, previousValue)
        } catch {
          rollbackErrors.push(key)
        }
      }
      setStorageError(
        rollbackErrors.length
          ? `Employee name change could not be saved, and some related browser records could not be restored (${rollbackErrors.join(', ')}). Reload and review those demo records.`
          : `Employee name change was not saved; related demo records were restored. ${error instanceof Error ? error.message : 'Browser storage error.'}`,
      )
      return false
    }

    setRelated(updatedRelated)
    setStore(updatedStore)
    setStorageError(null)
    return true
  }

  function handleSaveEmployee(values: EmployeeFormValues): string | null {
    const currentEmployee = editingEmployeeId
      ? store.employees.find((employee) => employee.id === editingEmployeeId)
      : undefined
    if (editingEmployeeId && !currentEmployee) {
      setStorageError('This employee record no longer exists. Reload the page before editing.')
      return 'This employee record no longer exists. Reload the page before editing.'
    }

    const nameKey = values.fullName.trim().toLocaleLowerCase()
    const duplicateName = store.employees.some(
      (employee) =>
        employee.id !== currentEmployee?.id &&
        employee.fullName.trim().toLocaleLowerCase() === nameKey,
    )
    if (duplicateName) {
      setStorageError(
        'Employee names must be unique because existing demo assignments refer to employees by name.',
      )
      return 'Employee names must be unique because existing demo assignments refer to employees by name.'
    }

    const emailKey = values.email.trim().toLocaleLowerCase()
    const duplicateEmail = store.employees.some(
      (employee) =>
        employee.id !== currentEmployee?.id &&
        employee.email.trim().toLocaleLowerCase() === emailKey,
    )
    if (duplicateEmail) {
      setStorageError('An employee already uses this email address.')
      return 'An employee already uses this email address.'
    }

    const removesLastAdmin =
      currentEmployee?.status === 'Active' &&
      currentEmployee.role === 'Admin' &&
      (values.status !== 'Active' || values.role !== 'Admin') &&
      adminCount <= 1
    if (removesLastAdmin) {
      setStorageError('At least one active Admin must remain in the demo directory.')
      return 'At least one active Admin must remain in the demo directory.'
    }

    const employee: Employee = {
      ...values,
      id: currentEmployee?.id ?? createEmployeeId(store.employees),
    }
    const updatedEmployees = currentEmployee
      ? store.employees.map((record) =>
          record.id === currentEmployee.id ? employee : record,
        )
      : [employee, ...store.employees]
    const updatedStore = { ...store, employees: updatedEmployees }
    const saved =
      currentEmployee && currentEmployee.fullName !== employee.fullName
        ? persistEmployeeRename(
            updatedStore,
            currentEmployee.fullName,
            employee.fullName,
          )
        : persistStore(updatedStore)
    if (!saved) return 'Employee changes could not be saved to localStorage.'
    setIsFormOpen(false)
    setEditingEmployeeId(null)
    setConfirmation(
      saved
        ? `${employee.fullName} was ${currentEmployee ? 'updated' : 'added'}.`
        : `${employee.fullName} was updated for this page session only; localStorage could not save the change.`,
    )
    return null
  }

  function handleToggleStatus(employee: Employee) {
    const nextStatus: EmployeeAccountStatus =
      employee.status === 'Active' ? 'Inactive' : 'Active'
    if (nextStatus === 'Inactive') {
      if (employee.role === 'Admin' && adminCount <= 1) {
        setStorageError('At least one active Admin must remain in the demo directory.')
        return
      }
      if (
        !window.confirm(
          `Deactivate ${employee.fullName}? Existing assignments remain attached to this demo employee.`,
        )
      ) {
        return
      }
    }
    const updatedEmployees = store.employees.map((record) =>
      record.id === employee.id ? { ...record, status: nextStatus } : record,
    )
    const saved = persistStore({ ...store, employees: updatedEmployees })
    setConfirmation(
      saved
        ? `${employee.fullName} is now ${nextStatus.toLowerCase()}.`
        : `Status changed for this page session only; localStorage could not save the change.`,
    )
  }

  function handlePermissionChange(
    role: EmployeeRole,
    permission: PermissionKey,
    enabled: boolean,
  ) {
    const updatedStore: EmployeeStore = {
      ...store,
      rolePermissions: {
        ...store.rolePermissions,
        [role]: {
          ...store.rolePermissions[role],
          [permission]: enabled,
        },
      },
    }
    const saved = persistStore(updatedStore)
    setConfirmation(
      saved
        ? `${role} demo permissions were updated.`
        : `Permission change is temporary for this page session; localStorage could not save it.`,
    )
  }

  function clearFilters() {
    setDepartmentFilter('')
    setRoleFilter('')
    setStatusFilter('')
    onSearchQueryChange('')
  }

  return (
    <div className="student-page employee-page">
      <div className="student-demo-notice">
        <span className="student-demo-dot" />
        <span>
          <strong>Employee demo directory</strong>
          <span className="student-notice-divider">·</span>
          Fictional records and browser-only settings; no authentication is implemented.
        </span>
      </div>

      {combinedStorageError && (
        <div className="student-storage-message" role="alert">
          {combinedStorageError}
        </div>
      )}
      {confirmation && (
        <div className="student-confirmation" role="status">
          <span>{confirmation}</span>
          <button
            aria-label="Dismiss confirmation"
            onClick={() => setConfirmation('')}
            type="button"
          >
            ×
          </button>
        </div>
      )}

      {selectedEmployee ? (
        <EmployeeProfile
          applications={related.applications}
          documents={related.documents}
          employee={selectedEmployee}
          followUps={related.followUps}
          leads={related.leads}
          onBack={() => setSelectedEmployeeId(null)}
          onEdit={() => {
            setEditingEmployeeId(selectedEmployee.id)
            setIsFormOpen(true)
          }}
          onToggleStatus={() => handleToggleStatus(selectedEmployee)}
          students={related.students}
          tasks={related.tasks}
        />
      ) : (
        <>
          <header className="student-page-heading">
            <div>
              <p className="student-eyebrow">TEAM &amp; ACCESS</p>
              <h1>Employee Management</h1>
              <p>Manage fictional employee records, assignments and demo role settings.</p>
            </div>
            {activeView === 'directory' && (
              <button
                className="student-primary-button"
                onClick={() => {
                  setStorageError(null)
                  setEditingEmployeeId(null)
                  setIsFormOpen(true)
                }}
                type="button"
              >
                <span aria-hidden="true">+</span>
                Add employee
              </button>
            )}
          </header>

          <div className="employee-view-tabs" role="tablist" aria-label="Employee management views">
            <button
              aria-selected={activeView === 'directory'}
              className={activeView === 'directory' ? 'employee-view-tab employee-view-tab-active' : 'employee-view-tab'}
              onClick={() => setActiveView('directory')}
              role="tab"
              type="button"
            >
              Employee directory
            </button>
            <button
              aria-selected={activeView === 'permissions'}
              className={activeView === 'permissions' ? 'employee-view-tab employee-view-tab-active' : 'employee-view-tab'}
              onClick={() => setActiveView('permissions')}
              role="tab"
              type="button"
            >
              Role permissions
            </button>
          </div>

          {activeView === 'directory' ? (
            <>
              <div className="student-summary-row employee-summary-row">
                <div className="student-summary-card">
                  <span className="summary-label">Total employees</span>
                  <strong>{store.employees.length}</strong>
                  <span className="summary-caption">Fictional demo directory</span>
                </div>
                <div className="student-summary-card">
                  <span className="summary-label">Active accounts</span>
                  <strong>{activeCount}</strong>
                  <span className="summary-caption">Available for new assignments</span>
                </div>
                <div className="student-summary-card">
                  <span className="summary-label">Managers</span>
                  <strong>{managerCount}</strong>
                  <span className="summary-caption">All account statuses</span>
                </div>
                <div className="student-summary-card">
                  <span className="summary-label">Active admins</span>
                  <strong>{adminCount}</strong>
                  <span className="summary-caption">At least one must remain active</span>
                </div>
              </div>

              <section aria-label="Employee records" className="student-list-panel">
                <div className="student-list-heading">
                  <div>
                    <h2>Employee directory</h2>
                    <p>
                      {filteredEmployees.length === store.employees.length
                        ? `${store.employees.length} employee records`
                        : `${filteredEmployees.length} of ${store.employees.length} employee records`}
                    </p>
                  </div>
                  <span className="student-list-caption">
                    Select an employee to view their profile and workload
                  </span>
                </div>

                <div className="student-filter-row employee-filter-row">
                  <label>
                    <span>Department</span>
                    <select
                      aria-label="Filter employees by department"
                      onChange={(event) => setDepartmentFilter(event.target.value)}
                      value={departmentFilter}
                    >
                      <option value="">All departments</option>
                      {[...new Set([
                        ...employeeDepartments,
                        ...store.employees.map((employee) => employee.department),
                      ])]
                        .sort()
                        .map((department) => <option key={department}>{department}</option>)}
                    </select>
                  </label>
                  <label>
                    <span>Role</span>
                    <select
                      aria-label="Filter employees by role"
                      onChange={(event) => setRoleFilter(event.target.value)}
                      value={roleFilter}
                    >
                      <option value="">All roles</option>
                      {employeeRoles.map((role) => <option key={role}>{role}</option>)}
                    </select>
                  </label>
                  <label>
                    <span>Account status</span>
                    <select
                      aria-label="Filter employees by account status"
                      onChange={(event) => setStatusFilter(event.target.value)}
                      value={statusFilter}
                    >
                      <option value="">All statuses</option>
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </label>
                  {(departmentFilter || roleFilter || statusFilter || searchQuery) && (
                    <button className="student-clear-filters" onClick={clearFilters} type="button">
                      Clear filters
                    </button>
                  )}
                </div>

                <EmployeeTable
                  employees={filteredEmployees}
                  onSelectEmployee={setSelectedEmployeeId}
                />
                <div className="student-table-footnote">
                  Employee assignments in this prototype use employee names
                  <span> · </span>
                  Active accounts appear in new assignment forms
                </div>
              </section>
            </>
          ) : (
            <RolePermissionsPanel
              onChange={handlePermissionChange}
              rolePermissions={store.rolePermissions}
            />
          )}
        </>
      )}

      {isFormOpen && (
        <EmployeeForm
          initialValues={editingEmployee ? toFormValues(editingEmployee) : undefined}
          isEditing={Boolean(editingEmployee)}
          onCancel={() => {
            setIsFormOpen(false)
            setEditingEmployeeId(null)
          }}
          onSave={handleSaveEmployee}
        />
      )}
    </div>
  )
}

export default EmployeeManagement
