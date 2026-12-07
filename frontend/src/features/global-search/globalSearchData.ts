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
  EMPLOYEE_STORAGE_KEY,
  loadEmployeeStore,
} from '../employees/employeeData'
import type { Employee } from '../employees/types'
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
import type { TaskRecord } from '../tasks/types'

export type SearchPage =
  | 'Students'
  | 'Leads & Enquiries'
  | 'Applications'
  | 'Tasks & Follow-ups'
  | 'Employees'
  | 'Documents'

export type SearchResult = {
  id: string
  type: string
  page: SearchPage
  title: string
  identifier: string
  detail: string
  searchable: string
}

export const GLOBAL_SEARCH_STORAGE_KEYS = [
  STUDENT_STORAGE_KEY,
  LEAD_STORAGE_KEY,
  APPLICATION_STORAGE_KEY,
  DOCUMENT_STORAGE_KEY,
  TASK_STORAGE_KEY,
  EMPLOYEE_STORAGE_KEY,
] as const

function readArray<T>(
  key: string,
  fallback: T[],
  isRecord: (value: unknown) => value is T,
): T[] {
  try {
    const stored = window.localStorage.getItem(key)
    if (stored === null) return fallback
    const parsed: unknown = JSON.parse(stored)
    return Array.isArray(parsed) && parsed.every(isRecord) ? parsed : fallback
  } catch {
    return fallback
  }
}

function readRecords() {
  const students = readArray(STUDENT_STORAGE_KEY, sampleStudents, isStudentRecord)
  const leads = readArray(LEAD_STORAGE_KEY, sampleLeads, isLeadRecord)
  const applications = readArray(
    APPLICATION_STORAGE_KEY,
    sampleApplications,
    isApplicationRecord,
  )
  const documents = readArray(
    DOCUMENT_STORAGE_KEY,
    sampleDocuments,
    isDocumentRecord,
  )
  const employees = loadEmployeeStore().store.employees
  let taskStore = sampleTaskStore
  try {
    const stored = window.localStorage.getItem(TASK_STORAGE_KEY)
    if (stored !== null) {
      const parsed: unknown = JSON.parse(stored)
      if (isTaskStore(parsed)) taskStore = parsed
    }
  } catch {
    taskStore = sampleTaskStore
  }

  return {
    students,
    leads,
    applications,
    documents,
    employees,
    tasks: taskStore.tasks,
  }
}

export function getGlobalSearchIndex(): SearchResult[] {
  const records = readRecords()
  const results: SearchResult[] = []
  const add = (
    record: Omit<SearchResult, 'searchable'>,
    fields: Array<string | undefined>,
  ) => {
    const searchable = fields.filter(Boolean).join(' ').toLowerCase()
    results.push({ ...record, searchable })
  }

  records.students.forEach((student: Student) =>
    add(
      {
        id: student.id,
        type: 'Student',
        page: 'Students',
        title: student.fullName,
        identifier: student.id,
        detail: `${student.intendedDestination} · ${student.intendedDegree} · ${student.email}`,
      },
      [
        student.fullName,
        student.id,
        student.email,
        student.phone,
        student.intendedDestination,
        student.intendedDegree,
        student.preferredSubject,
      ],
    ),
  )

  records.leads.forEach((lead: Lead) =>
    add(
      {
        id: lead.id,
        type: 'Lead',
        page: 'Leads & Enquiries',
        title: lead.fullName,
        identifier: lead.id,
        detail: `${lead.intendedDestination} · ${lead.status} · ${lead.phone}`,
      },
      [
        lead.fullName,
        lead.id,
        lead.email,
        lead.phone,
        lead.city,
        lead.intendedDestination,
        lead.intendedDegree,
        lead.preferredSubject,
      ],
    ),
  )

  records.applications.forEach((application: ApplicationRecord) =>
    add(
      {
        id: application.id,
        type: 'Application',
        page: 'Applications',
        title: application.studentName,
        identifier: application.id,
        detail: `${application.university} · ${application.program} · ${application.status}`,
      },
      [
        application.id,
        application.studentName,
        application.studentId,
        application.country,
        application.university,
        application.program,
        application.intake,
        application.assignedEmployee,
      ],
    ),
  )

  records.tasks.forEach((task: TaskRecord) =>
    add(
      {
        id: task.id,
        type: 'Task',
        page: 'Tasks & Follow-ups',
        title: task.title,
        identifier: task.id,
        detail: `${task.status} · Due ${task.dueAt || 'not set'} · ${task.assignedEmployee}`,
      },
      [
        task.title,
        task.id,
        task.description,
        task.studentId,
        task.leadId,
        task.applicationId,
        task.assignedEmployee,
      ],
    ),
  )

  records.employees.forEach((employee: Employee) =>
    add(
      {
        id: employee.id,
        type: 'Employee',
        page: 'Employees',
        title: employee.fullName,
        identifier: employee.id,
        detail: `${employee.jobTitle} · ${employee.department} · ${employee.email}`,
      },
      [
        employee.fullName,
        employee.id,
        employee.email,
        employee.phone,
        employee.jobTitle,
        employee.department,
      ],
    ),
  )

  records.documents.forEach((document: StudentDocument) =>
    add(
      {
        id: document.id,
        type: 'Document',
        page: 'Documents',
        title: document.fileName,
        identifier: document.id,
        detail: `${document.studentName} · ${document.category} · ${document.status}`,
      },
      [
        document.fileName,
        document.id,
        document.category,
        document.studentName,
        document.studentId,
        document.applicationId,
        document.uploadedBy,
        document.status,
      ],
    ),
  )

  return results
}

export function searchGlobalRecords(index: SearchResult[], query: string) {
  const normalized = query.trim().toLowerCase()
  return normalized
    ? index.filter((result) => result.searchable.includes(normalized))
    : []
}

export type GlobalRecords = ReturnType<typeof readRecords>

export function getGlobalRecords(): GlobalRecords {
  return readRecords()
}
