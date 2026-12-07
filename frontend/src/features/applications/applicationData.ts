import { employees, sampleStudents } from '../students/studentData'
import { DEFAULT_SYSTEM_SETTINGS, getSystemSettings } from '../settings/systemSettingsData'
import type {
  ApplicationRecord,
  ApplicationStatus,
} from './types'

export const APPLICATION_STORAGE_KEY = 'pak-euro-links-demo-applications-v1'

export const applicationStatuses: ApplicationStatus[] =
  DEFAULT_SYSTEM_SETTINGS.configuration.applicationStatuses

export const applicationEmployees = employees
export const applicationCountries = DEFAULT_SYSTEM_SETTINGS.configuration.countries

export function getApplicationStatuses() {
  return getSystemSettings().configuration.applicationStatuses
}

export function getApplicationCountries() {
  return getSystemSettings().configuration.countries
}

const sampleStudent = (id: string) => {
  const student = sampleStudents.find((record) => record.id === id)
  if (!student) throw new Error(`Missing sample student ${id}.`)
  return student
}

function sampleApplication(
  sequence: string,
  studentId: string,
  university: string,
  program: string,
  country: string,
  intake: string,
  assignedEmployee: string,
  submissionDate: string,
  status: ApplicationStatus,
  notes: string,
  deadlines: Array<{ label: string; date: string }>,
  changedAt: string,
): ApplicationRecord {
  const student = sampleStudent(studentId)
  const id = `PEL-APP-2026-${sequence}`

  return {
    id,
    studentId: student.id,
    studentName: student.fullName,
    country,
    university,
    program,
    intake,
    assignedEmployee,
    submissionDate,
    status,
    notes,
    deadlines: deadlines.map((deadline, index) => ({
      id: `${id}-deadline-${index + 1}`,
      ...deadline,
    })),
    statusHistory: [
      {
        id: `${id}-status-1`,
        status,
        changedAt,
        changedBy: assignedEmployee,
        note: `Application added with status ${status}.`,
      },
    ],
    updates: [],
    createdAt: `${changedAt}T09:00:00`,
    updatedAt: `${changedAt}T09:00:00`,
  }
}

export const sampleApplications: ApplicationRecord[] = [
  sampleApplication(
    '0001',
    'PEL-2026-0001',
    'University of Leeds',
    'MSc Business Analytics',
    'United Kingdom',
    'Fall 2027',
    'Sara Ahmed',
    '2026-11-12',
    'Under Review',
    'The application has been submitted and is awaiting an admissions decision.',
    [
      { label: 'Document deadline', date: '2027-01-15' },
      { label: 'Tuition deposit', date: '2027-05-01' },
    ],
    '2026-11-12',
  ),
  sampleApplication(
    '0002',
    'PEL-2026-0002',
    'Technical University of Munich',
    'BSc Computer Science',
    'Germany',
    'Fall 2027',
    'Usman Raza',
    '',
    'Documents Pending',
    'Waiting for the final academic transcript and language certificate.',
    [{ label: 'Application deadline', date: '2027-03-31' }],
    '2026-11-15',
  ),
  sampleApplication(
    '0003',
    'PEL-2026-0003',
    'Leiden University',
    'PhD in Political Science',
    'Netherlands',
    'Fall 2027',
    'Mariam Khalid',
    '2026-11-09',
    'Conditional Offer',
    'Conditional offer received; the student is preparing the requested documents.',
    [
      { label: 'Offer response', date: '2026-12-20' },
      { label: 'Tuition deposit', date: '2027-01-10' },
    ],
    '2026-11-16',
  ),
  sampleApplication(
    '0004',
    'PEL-2026-0004',
    'University of Birmingham',
    'MBA',
    'United Kingdom',
    'Spring 2027',
    'Fatima Noor',
    '2026-11-07',
    'Unconditional Offer',
    'Unconditional offer received. The student is reviewing funding options.',
    [{ label: 'Tuition deposit', date: '2026-12-15' }],
    '2026-11-14',
  ),
  sampleApplication(
    '0005',
    'PEL-2026-0005',
    'University of Queensland',
    'Master of Clinical Psychology',
    'Australia',
    'Fall 2027',
    'Sara Ahmed',
    '',
    'Not Started',
    'Shortlist agreed. Begin document preparation after the English test result arrives.',
    [{ label: 'Application deadline', date: '2027-04-30' }],
    '2026-11-10',
  ),
  sampleApplication(
    '0006',
    'PEL-2026-0006',
    'University College Dublin',
    'MSc Sustainable Energy Engineering',
    'Ireland',
    'Fall 2027',
    'Usman Raza',
    '2026-11-13',
    'Submitted',
    'Submitted through the university portal; confirmation email saved.',
    [
      { label: 'Document deadline', date: '2026-12-01' },
      { label: 'Application deadline', date: '2027-02-01' },
    ],
    '2026-11-13',
  ),
]

export function isApplicationStatus(value: unknown): value is ApplicationStatus {
  return (
    typeof value === 'string' &&
    getSystemSettings().configuration.applicationStatuses.includes(value)
  )
}

export function isApplicationRecord(value: unknown): value is ApplicationRecord {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>

  return (
    [
      'id',
      'studentId',
      'studentName',
      'country',
      'university',
      'program',
      'intake',
      'assignedEmployee',
      'submissionDate',
      'notes',
      'createdAt',
      'updatedAt',
    ].every((field) => typeof record[field] === 'string') &&
    isApplicationStatus(record.status) &&
    Array.isArray(record.deadlines) &&
    record.deadlines.every(
      (deadline: unknown) =>
        typeof deadline === 'object' &&
        deadline !== null &&
        typeof (deadline as Record<string, unknown>).id === 'string' &&
        typeof (deadline as Record<string, unknown>).label === 'string' &&
        typeof (deadline as Record<string, unknown>).date === 'string',
    ) &&
    Array.isArray(record.statusHistory) &&
    record.statusHistory.every(
      (entry: unknown) =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as Record<string, unknown>).id === 'string' &&
        isApplicationStatus((entry as Record<string, unknown>).status) &&
        typeof (entry as Record<string, unknown>).changedAt === 'string' &&
        typeof (entry as Record<string, unknown>).changedBy === 'string' &&
        typeof (entry as Record<string, unknown>).note === 'string',
    ) &&
    Array.isArray(record.updates) &&
    record.updates.every(
      (update: unknown) =>
        typeof update === 'object' &&
        update !== null &&
        typeof (update as Record<string, unknown>).id === 'string' &&
        typeof (update as Record<string, unknown>).text === 'string' &&
        typeof (update as Record<string, unknown>).createdAt === 'string' &&
        typeof (update as Record<string, unknown>).createdBy === 'string',
    )
  )
}

export function createApplicationId(
  applications: ApplicationRecord[],
  year = new Date().getFullYear(),
) {
  const prefix = `PEL-APP-${year}-`
  const lastSequence = applications.reduce((highest, application) => {
    if (!application.id.startsWith(prefix)) return highest
    const sequence = Number(application.id.slice(prefix.length))
    return Number.isInteger(sequence) ? Math.max(highest, sequence) : highest
  }, 0)

  return `${prefix}${String(lastSequence + 1).padStart(4, '0')}`
}

export function getApplicationLocalDate() {
  const today = new Date()
  return [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-')
}

