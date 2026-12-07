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
  isEmployeeStore,
  sampleEmployeeStore,
  EMPLOYEE_STORAGE_KEY,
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
  isTaskOverdue,
  isTaskStore,
  sampleTaskStore,
  TASK_STORAGE_KEY,
} from '../tasks/taskData'
import type { FollowUpRecord, TaskRecord } from '../tasks/types'

export type DatePreset =
  | 'today'
  | 'last-7-days'
  | 'last-30-days'
  | 'last-90-days'
  | 'this-year'
  | 'custom'

export type DateRange = {
  start: string
  end: string
}

export type ReportRecords = {
  students: Student[]
  leads: Lead[]
  applications: ApplicationRecord[]
  documents: StudentDocument[]
  tasks: TaskRecord[]
  followUps: FollowUpRecord[]
  employees: Employee[]
  errors: string[]
}

export type CountItem = {
  label: string
  value: number
}

export type TrendPoint = {
  label: string
  value: number
}

export type ReportView = {
  students: Student[]
  leads: Lead[]
  applications: ApplicationRecord[]
  submittedApplications: ApplicationRecord[]
  documents: StudentDocument[]
  tasks: TaskRecord[]
  pendingTasks: TaskRecord[]
  completedTasks: TaskRecord[]
  overdueTasks: TaskRecord[]
  conversionRate: number
  convertedLeads: number
  offersReceived: number
  rejectedApplications: number
  visaApprovedStudents: number
  studentDestinations: CountItem[]
  studentQualifications: CountItem[]
  studentDegrees: CountItem[]
  studentAssignments: CountItem[]
  applicationsByCountry: CountItem[]
  applicationsByUniversity: CountItem[]
  applicationsByIntake: CountItem[]
  applicationsByStatus: CountItem[]
  documentsByStatus: CountItem[]
  registrationTrend: TrendPoint[]
  conversionTrend: TrendPoint[]
  submissionTrend: TrendPoint[]
  employeeMetrics: EmployeeMetric[]
}

export type EmployeeMetric = {
  employee: Employee
  studentsAssigned: number
  leadsHandled: number
  applicationsManaged: number
  tasksCompleted: number
  pendingTasks: number
  overdueTasks: number
  followUpActivity: number
}

type LoadResult<T> = {
  records: T[]
  error: string | null
}

const datePresets: DatePreset[] = [
  'today',
  'last-7-days',
  'last-30-days',
  'last-90-days',
  'this-year',
  'custom',
]

export const reportDateOptions: { value: DatePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'last-7-days', label: 'Last 7 days' },
  { value: 'last-30-days', label: 'Last 30 days' },
  { value: 'last-90-days', label: 'Last 90 days' },
  { value: 'this-year', label: 'This year' },
  { value: 'custom', label: 'Custom range' },
]

function readStoredRecords<T>(
  key: string,
  fallback: T[],
  isRecord: (value: unknown) => value is T,
  label: string,
): LoadResult<T> {
  try {
    const stored = window.localStorage.getItem(key)
    if (stored === null) return { records: fallback, error: null }

    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed) || !parsed.every(isRecord)) {
      return {
        records: fallback,
        error: `Saved ${label} are invalid. Fictional sample records are shown for that section.`,
      }
    }

    return { records: parsed, error: null }
  } catch (error) {
    const reason =
      error instanceof SyntaxError
        ? `Saved ${label} contain invalid JSON.`
        : `Browser storage could not read ${label}.`
    return {
      records: fallback,
      error: `${reason} Fictional sample records are shown for that section.`,
    }
  }
}

function loadTaskRecords(): { tasks: TaskRecord[]; followUps: FollowUpRecord[]; error: string | null } {
  try {
    const stored = window.localStorage.getItem(TASK_STORAGE_KEY)
    if (stored === null) {
      return {
        tasks: sampleTaskStore.tasks,
        followUps: sampleTaskStore.followUps,
        error: null,
      }
    }

    const parsed: unknown = JSON.parse(stored)
    if (!isTaskStore(parsed)) {
      return {
        tasks: sampleTaskStore.tasks,
        followUps: sampleTaskStore.followUps,
        error: 'Saved task data are invalid. Fictional sample task records are shown instead.',
      }
    }
    return { tasks: parsed.tasks, followUps: parsed.followUps, error: null }
  } catch (error) {
    const reason =
      error instanceof SyntaxError
        ? 'Saved task data contain invalid JSON.'
        : 'Browser storage could not read task data.'
    return {
      tasks: sampleTaskStore.tasks,
      followUps: sampleTaskStore.followUps,
      error: `${reason} Fictional sample task records are shown instead.`,
    }
  }
}

function loadEmployees(): { employees: Employee[]; error: string | null } {
  try {
    const stored = window.localStorage.getItem(EMPLOYEE_STORAGE_KEY)
    if (stored === null) return { employees: sampleEmployeeStore.employees, error: null }

    const parsed: unknown = JSON.parse(stored)
    if (!isEmployeeStore(parsed)) {
      return {
        employees: sampleEmployeeStore.employees,
        error: 'Saved employee data are invalid. Fictional sample employees are shown instead.',
      }
    }
    return { employees: parsed.employees, error: null }
  } catch (error) {
    const reason =
      error instanceof SyntaxError
        ? 'Saved employee data contain invalid JSON.'
        : 'Browser storage could not read employee data.'
    return {
      employees: sampleEmployeeStore.employees,
      error: `${reason} Fictional sample employees are shown instead.`,
    }
  }
}

export function loadReportRecords(): ReportRecords {
  const students = readStoredRecords(
    STUDENT_STORAGE_KEY,
    sampleStudents,
    isStudentRecord,
    'student records',
  )
  const leads = readStoredRecords(LEAD_STORAGE_KEY, sampleLeads, isLeadRecord, 'lead records')
  const applications = readStoredRecords(
    APPLICATION_STORAGE_KEY,
    sampleApplications,
    isApplicationRecord,
    'application records',
  )
  const documents = readStoredRecords(
    DOCUMENT_STORAGE_KEY,
    sampleDocuments,
    isDocumentRecord,
    'document records',
  )
  const taskData = loadTaskRecords()
  const employeeData = loadEmployees()

  return {
    students: students.records,
    leads: leads.records,
    applications: applications.records,
    documents: documents.records,
    tasks: taskData.tasks,
    followUps: taskData.followUps,
    employees: employeeData.employees,
    errors: [
      students.error,
      leads.error,
      applications.error,
      documents.error,
      taskData.error,
      employeeData.error,
    ].filter((error): error is string => Boolean(error)),
  }
}

function toLocalDate(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function parseLocalDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.slice(0, 10))) return null
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  if (!year || !month || !day) return null
  const date = new Date(year, month - 1, day)
  return Number.isNaN(date.getTime()) || toLocalDate(date) !== value.slice(0, 10)
    ? null
    : date
}

export function getDateRange(
  preset: DatePreset,
  now: Date,
  customStart: string,
  customEnd: string,
): DateRange {
  const end = toLocalDate(now)
  if (preset === 'custom') {
    return { start: customStart, end: customEnd }
  }

  const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  switch (preset) {
    case 'today':
      break
    case 'last-7-days':
      startDate.setDate(startDate.getDate() - 6)
      break
    case 'last-30-days':
      startDate.setDate(startDate.getDate() - 29)
      break
    case 'last-90-days':
      startDate.setDate(startDate.getDate() - 89)
      break
    case 'this-year':
      startDate.setMonth(0, 1)
      break
  }
  return { start: toLocalDate(startDate), end }
}

export function isValidDateRange(range: DateRange) {
  if (!range.start || !range.end) return false
  if (!parseLocalDate(range.start) || !parseLocalDate(range.end)) return false
  return range.start <= range.end
}

function dateInRange(value: string, range: DateRange) {
  if (!value || !isValidDateRange(range)) return false
  const date = value.slice(0, 10)
  if (!parseLocalDate(date)) return false
  return date >= range.start && date <= range.end
}

const submittedStatuses = new Set([
  'Submitted',
  'Under Review',
  'Conditional Offer',
  'Unconditional Offer',
  'Rejected',
  'Withdrawn',
])

function getApplicationSubmittedDate(application: ApplicationRecord) {
  if (application.submissionDate) return application.submissionDate
  if (!submittedStatuses.has(application.status)) return ''
  const submissionStatus = application.statusHistory.find((entry) =>
    submittedStatuses.has(entry.status),
  )
  return submissionStatus?.changedAt ?? ''
}

function containsQuery(values: Array<string | undefined>, query: string) {
  return (
    !query ||
    values
      .filter((value): value is string => typeof value === 'string')
      .join(' ')
      .toLowerCase()
      .includes(query)
  )
}

function countBy<T>(records: T[], getLabel: (record: T) => string) {
  const counts = new Map<string, number>()
  records.forEach((record) => {
    const label = getLabel(record).trim() || 'Not specified'
    counts.set(label, (counts.get(label) ?? 0) + 1)
  })
  return [...counts.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((first, second) => second.value - first.value || first.label.localeCompare(second.label))
}

function getTaskCompletionDate(task: TaskRecord) {
  const completedEntry = task.statusHistory.find((entry) => entry.status === 'Completed')
  return completedEntry?.changedAt || task.updatedAt
}

function getWeekStart(value: string) {
  const date = parseLocalDate(value)
  if (!date) return value
  const weekday = date.getDay() || 7
  date.setDate(date.getDate() - weekday + 1)
  return toLocalDate(date)
}

function getTrendBucket(date: string, granularity: 'day' | 'week' | 'month') {
  if (granularity === 'day') return date.slice(0, 10)
  if (granularity === 'week') return getWeekStart(date)
  return date.slice(0, 7)
}

function formatTrendLabel(bucket: string, granularity: 'day' | 'week' | 'month') {
  if (granularity === 'month') {
    const date = parseLocalDate(`${bucket}-01`)
    return date
      ? new Intl.DateTimeFormat('en', { month: 'short', year: '2-digit' }).format(date)
      : bucket
  }
  const date = parseLocalDate(bucket)
  return date
    ? new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' }).format(date)
    : bucket
}

function buildTrend<T>(
  records: T[],
  dateRange: DateRange,
  getDate: (record: T) => string,
): TrendPoint[] {
  if (!isValidDateRange(dateRange)) return []
  const startDate = parseLocalDate(dateRange.start)
  const endDate = parseLocalDate(dateRange.end)
  if (!startDate || !endDate) return []

  const dayCount = Math.floor((endDate.getTime() - startDate.getTime()) / 86_400_000) + 1
  const granularity = dayCount <= 14 ? 'day' : dayCount <= 100 ? 'week' : 'month'
  const bucketKeys = new Set<string>()
  const cursor = new Date(startDate)

  if (granularity === 'week') {
    const firstWeek = parseLocalDate(getWeekStart(dateRange.start))
    if (firstWeek) cursor.setTime(firstWeek.getTime())
  } else if (granularity === 'month') {
    cursor.setDate(1)
  }

  while (cursor <= endDate) {
    const currentDate = toLocalDate(cursor)
    bucketKeys.add(getTrendBucket(currentDate, granularity))
    if (granularity === 'day') cursor.setDate(cursor.getDate() + 1)
    else if (granularity === 'week') cursor.setDate(cursor.getDate() + 7)
    else cursor.setMonth(cursor.getMonth() + 1)
  }
  bucketKeys.add(getTrendBucket(dateRange.end, granularity))

  const values = new Map<string, number>()
  records.forEach((record) => {
    const date = getDate(record)
    if (!dateInRange(date, dateRange)) return
    const bucket = getTrendBucket(date, granularity)
    values.set(bucket, (values.get(bucket) ?? 0) + 1)
  })

  return [...bucketKeys]
    .sort()
    .map((bucket) => ({
      label: formatTrendLabel(bucket, granularity),
      value: values.get(bucket) ?? 0,
    }))
}

export function buildReportView(
  data: ReportRecords,
  range: DateRange,
  queryValue: string,
  now: Date,
): ReportView {
  const query = queryValue.trim().toLowerCase()
  const matchingStudents = data.students.filter((student) =>
    containsQuery(
      [
        student.id,
        student.fullName,
        student.email,
        student.intendedDestination,
        student.educationLevel,
        student.intendedDegree,
        student.assignedEmployee,
      ],
      query,
    ),
  )
  const matchingLeads = data.leads.filter((lead) =>
    containsQuery(
      [
        lead.id,
        lead.fullName,
        lead.email,
        lead.intendedDestination,
        lead.intendedDegree,
        lead.source,
        lead.assignedEmployee,
      ],
      query,
    ),
  )
  const matchingApplications = data.applications.filter((application) =>
    containsQuery(
      [
        application.id,
        application.studentName,
        application.studentId,
        application.country,
        application.university,
        application.program,
        application.intake,
        application.status,
        application.assignedEmployee,
      ],
      query,
    ),
  )
  const matchingDocuments = data.documents.filter((document) =>
    containsQuery(
      [
        document.id,
        document.fileName,
        document.studentName,
        document.category,
        document.status,
        document.uploadedBy,
      ],
      query,
    ),
  )
  const matchingTasks = data.tasks.filter((task) =>
    containsQuery(
      [
        task.id,
        task.title,
        task.description,
        task.category,
        task.assignedEmployee,
        task.status,
      ],
      query,
    ),
  )
  const matchingEmployees = data.employees.filter((employee) =>
    containsQuery(
      [
        employee.id,
        employee.fullName,
        employee.email,
        employee.department,
        employee.jobTitle,
        employee.role,
        employee.status,
      ],
      query,
    ),
  )

  const students = matchingStudents.filter((student) =>
    dateInRange(student.registrationDate, range),
  )
  const leads = matchingLeads.filter((lead) => dateInRange(lead.enquiryDate, range))
  const applications = matchingApplications.filter((application) =>
    dateInRange(application.createdAt, range),
  )
  const submittedApplications = matchingApplications.filter((application) =>
    dateInRange(getApplicationSubmittedDate(application), range),
  )
  const documents = matchingDocuments.filter((document) =>
    dateInRange(document.uploadedAt, range),
  )
  const tasks = matchingTasks.filter((task) => dateInRange(task.createdAt, range))
  const dueTasks = matchingTasks.filter((task) => dateInRange(task.dueAt, range))
  const pendingTasks = dueTasks.filter(
    (task) => task.status === 'Pending' || task.status === 'In Progress',
  )
  const completedTasks = matchingTasks.filter(
    (task) =>
      task.status === 'Completed' &&
      dateInRange(getTaskCompletionDate(task), range),
  )
  const overdueTasks = pendingTasks.filter(
    (task) => isTaskOverdue(task, now),
  )
  const convertedInLeadCohort = leads.filter((lead) => Boolean(lead.conversion))
  const offersReceived = applications.filter(
    (application) =>
      application.status === 'Conditional Offer' ||
      application.status === 'Unconditional Offer',
  ).length
  const rejectedApplications = applications.filter(
    (application) => application.status === 'Rejected',
  ).length

  const leadContacts = matchingLeads.flatMap((lead) => lead.contactHistory)
  const followUpEvents = [
    ...leadContacts.map((contact) => ({
      employee: contact.employee,
      occurredAt: contact.contactedAt,
    })),
    ...data.followUps.map((followUp) => ({
      employee: followUp.employee,
      occurredAt: followUp.occurredAt,
    })),
  ]

  const employeeMetrics: EmployeeMetric[] = matchingEmployees
    .map((employee) => {
      const employeePending = pendingTasks.filter(
        (task) => task.assignedEmployee === employee.fullName,
      )
      return {
        employee,
        studentsAssigned: students.filter(
          (student) => student.assignedEmployee === employee.fullName,
        ).length,
        leadsHandled: leads.filter(
          (lead) => lead.assignedEmployee === employee.fullName,
        ).length,
        applicationsManaged: applications.filter(
          (application) => application.assignedEmployee === employee.fullName,
        ).length,
        tasksCompleted: completedTasks.filter(
          (task) => task.assignedEmployee === employee.fullName,
        ).length,
        pendingTasks: employeePending.length,
        overdueTasks: employeePending.filter(
          (task) => isTaskOverdue(task, now),
        ).length,
        followUpActivity: followUpEvents.filter(
          (event) =>
            event.employee === employee.fullName &&
            dateInRange(event.occurredAt, range),
        ).length,
      }
    })
    .sort((first, second) => first.employee.fullName.localeCompare(second.employee.fullName))

  const convertedByDate = matchingLeads.filter((lead) => lead.conversion)

  return {
    students,
    leads,
    applications,
    submittedApplications,
    documents,
    tasks,
    pendingTasks,
    completedTasks,
    overdueTasks,
    conversionRate:
      leads.length === 0
        ? 0
        : Math.round((convertedInLeadCohort.length / leads.length) * 1000) / 10,
    convertedLeads: convertedInLeadCohort.length,
    offersReceived,
    rejectedApplications,
    visaApprovedStudents: students.filter((student) => student.status === 'Visa approved').length,
    studentDestinations: countBy(students, (student) => student.intendedDestination),
    studentQualifications: countBy(students, (student) => student.educationLevel),
    studentDegrees: countBy(students, (student) => student.intendedDegree),
    studentAssignments: countBy(students, (student) => student.assignedEmployee),
    applicationsByCountry: countBy(applications, (application) => application.country),
    applicationsByUniversity: countBy(applications, (application) => application.university).slice(0, 8),
    applicationsByIntake: countBy(applications, (application) => application.intake),
    applicationsByStatus: countBy(applications, (application) => application.status),
    documentsByStatus: countBy(documents, (document) => document.status),
    registrationTrend: buildTrend(
      matchingStudents,
      range,
      (student) => student.registrationDate,
    ),
    conversionTrend: buildTrend(
      convertedByDate,
      range,
      (lead) => lead.conversion?.convertedAt ?? '',
    ),
    submissionTrend: buildTrend(
      matchingApplications,
      range,
      getApplicationSubmittedDate,
    ),
    employeeMetrics,
  }
}

export function formatReportDate(value: string) {
  const date = parseLocalDate(value)
  return date
    ? new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(date)
    : value
}

export function formatReportNumber(value: number) {
  return new Intl.NumberFormat('en').format(value)
}

export function isReportDatePreset(value: string): value is DatePreset {
  return datePresets.includes(value as DatePreset)
}
