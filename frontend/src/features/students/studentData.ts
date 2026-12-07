import type { Student, StudentStatus } from './types'
import { sampleEmployees } from '../employees/employeeData'
import {
  DEFAULT_SYSTEM_SETTINGS,
  formatSystemDate,
} from '../settings/systemSettingsData'

export const STUDENT_STORAGE_KEY = 'pak-euro-links-demo-students-v1'

export const destinations = DEFAULT_SYSTEM_SETTINGS.configuration.countries

export const studentStatuses: StudentStatus[] = [
  'New enquiry',
  'In progress',
  'Offer received',
  'Visa approved',
  'On hold',
]

export const educationLevels = [
  'Higher Secondary',
  'Bachelor’s',
  'Master’s',
  'PhD',
  'Other',
]

export const employees = sampleEmployees.map((employee) => employee.fullName)

export const sampleStudents: Student[] = [
  {
    id: 'PEL-2026-0001',
    fullName: 'Ayesha Khan',
    email: 'ayesha.khan@example.test',
    phone: 'Not provided (sample)',
    dateOfBirth: '2002-04-18',
    city: 'Lahore',
    educationLevel: 'Bachelor’s',
    previousQualification: 'BBA, University of the Punjab',
    academicScore: '3.62 CGPA',
    intendedDestination: 'United Kingdom',
    intendedDegree: 'Master’s',
    preferredSubject: 'Business Analytics',
    assignedEmployee: 'Sara Ahmed',
    registrationDate: '2026-11-12',
    status: 'In progress',
    notes: 'Interested in September 2027 intake. Prefers universities in Leeds or Manchester.',
    applications: [
      {
        reference: 'APP-2026-0842',
        institution: 'University of Leeds',
        program: 'MSc Business Analytics',
        status: 'Under review',
        updatedAt: '2026-11-15',
      },
    ],
    activity: [
      {
        id: 'activity-0001-a',
        actor: 'Sara Ahmed',
        description: 'Uploaded the student’s academic transcript.',
        occurredAt: '2026-11-15T10:20:00',
      },
      {
        id: 'activity-0001-b',
        actor: 'Amina Rahman',
        description: 'Registration completed and profile assigned to Sara Ahmed.',
        occurredAt: '2026-11-12T09:10:00',
      },
    ],
  },
  {
    id: 'PEL-2026-0002',
    fullName: 'Hamza Siddiqui',
    email: 'hamza.siddiqui@example.test',
    phone: 'Not provided (sample)',
    dateOfBirth: '2004-09-02',
    city: 'Karachi',
    educationLevel: 'Higher Secondary',
    previousQualification: 'Intermediate (Pre-Engineering)',
    academicScore: '87%',
    intendedDestination: 'Germany',
    intendedDegree: 'Bachelor’s',
    preferredSubject: 'Computer Science',
    assignedEmployee: 'Usman Raza',
    registrationDate: '2026-11-11',
    status: 'New enquiry',
    notes: 'Asked for information about English-taught computing programs and foundation requirements.',
    applications: [],
    activity: [
      {
        id: 'activity-0002-a',
        actor: 'Usman Raza',
        description: 'Scheduled an introductory consultation.',
        occurredAt: '2026-11-11T14:35:00',
      },
    ],
  },
  {
    id: 'PEL-2026-0003',
    fullName: 'Maryam Iqbal',
    email: 'maryam.iqbal@example.test',
    phone: 'Not provided (sample)',
    dateOfBirth: '2000-12-11',
    city: 'Islamabad',
    educationLevel: 'Master’s',
    previousQualification: 'MA International Relations, Quaid-i-Azam University',
    academicScore: '3.71 CGPA',
    intendedDestination: 'Netherlands',
    intendedDegree: 'PhD',
    preferredSubject: 'International Relations',
    assignedEmployee: 'Mariam Khalid',
    registrationDate: '2026-11-09',
    status: 'Visa approved',
    notes: 'Research proposal shared with prospective supervisors. Visa approval received for the planned intake.',
    applications: [
      {
        reference: 'APP-2026-0829',
        institution: 'Leiden University',
        program: 'PhD in Political Science',
        status: 'Visa approved',
        updatedAt: '2026-11-16',
      },
    ],
    activity: [
      {
        id: 'activity-0003-a',
        actor: 'Mariam Khalid',
        description: 'Recorded the student’s visa approval.',
        occurredAt: '2026-11-16T12:05:00',
      },
      {
        id: 'activity-0003-b',
        actor: 'Mariam Khalid',
        description: 'Added the final admission letter to the application record.',
        occurredAt: '2026-11-10T11:40:00',
      },
    ],
  },
  {
    id: 'PEL-2026-0004',
    fullName: 'Omar Farooq',
    email: 'omar.farooq@example.test',
    phone: 'Not provided (sample)',
    dateOfBirth: '1998-06-27',
    city: 'Lahore',
    educationLevel: 'Bachelor’s',
    previousQualification: 'BS Accounting & Finance, LUMS',
    academicScore: '3.48 CGPA',
    intendedDestination: 'United Kingdom',
    intendedDegree: 'Master’s',
    preferredSubject: 'Business Administration',
    assignedEmployee: 'Fatima Noor',
    registrationDate: '2026-11-07',
    status: 'Offer received',
    notes: 'Conditional offer received; student is preparing the remaining financial documents.',
    applications: [
      {
        reference: 'APP-2026-0816',
        institution: 'University of Birmingham',
        program: 'MBA',
        status: 'Offer received',
        updatedAt: '2026-11-14',
      },
    ],
    activity: [
      {
        id: 'activity-0004-a',
        actor: 'Fatima Noor',
        description: 'Recorded a conditional offer from the University of Birmingham.',
        occurredAt: '2026-11-14T15:15:00',
      },
    ],
  },
  {
    id: 'PEL-2026-0005',
    fullName: 'Zainab Shah',
    email: 'zainab.shah@example.test',
    phone: 'Not provided (sample)',
    dateOfBirth: '2003-02-14',
    city: 'Peshawar',
    educationLevel: 'Bachelor’s',
    previousQualification: 'BS Psychology, University of Peshawar',
    academicScore: '3.55 CGPA',
    intendedDestination: 'Australia',
    intendedDegree: 'Master’s',
    preferredSubject: 'Clinical Psychology',
    assignedEmployee: 'Sara Ahmed',
    registrationDate: '2026-10-29',
    status: 'On hold',
    notes: 'Requested a pause while collecting updated English-language test results.',
    applications: [],
    activity: [
      {
        id: 'activity-0005-a',
        actor: 'Sara Ahmed',
        description: 'Changed the student status to on hold at the student’s request.',
        occurredAt: '2026-11-03T10:30:00',
      },
    ],
  },
  {
    id: 'PEL-2026-0006',
    fullName: 'Bilal Mahmood',
    email: 'bilal.mahmood@example.test',
    phone: 'Not provided (sample)',
    dateOfBirth: '2001-08-09',
    city: 'Rawalpindi',
    educationLevel: 'Bachelor’s',
    previousQualification: 'BS Mechanical Engineering, COMSATS University',
    academicScore: '82%',
    intendedDestination: 'Ireland',
    intendedDegree: 'Master’s',
    preferredSubject: 'Renewable Energy Engineering',
    assignedEmployee: 'Usman Raza',
    registrationDate: '2026-10-25',
    status: 'In progress',
    notes: 'Shortlist reviewed; student prefers programs with an industry placement option.',
    applications: [
      {
        reference: 'APP-2026-0794',
        institution: 'University College Dublin',
        program: 'MSc Sustainable Energy & Green Technologies',
        status: 'Documents needed',
        updatedAt: '2026-11-13',
      },
    ],
    activity: [
      {
        id: 'activity-0006-a',
        actor: 'Usman Raza',
        description: 'Requested a certified copy of the final degree transcript.',
        occurredAt: '2026-11-13T09:45:00',
      },
    ],
  },
]

export function isStudentRecord(value: unknown): value is Student {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>

  return (
    [
      'id',
      'fullName',
      'email',
      'phone',
      'dateOfBirth',
      'city',
      'educationLevel',
      'previousQualification',
      'academicScore',
      'intendedDestination',
      'intendedDegree',
      'preferredSubject',
      'assignedEmployee',
      'registrationDate',
      'status',
      'notes',
    ].every((field) => typeof record[field] === 'string') &&
    Array.isArray(record.applications) &&
    Array.isArray(record.activity)
  )
}

export function createStudentId(students: Student[], year = new Date().getFullYear()) {
  const prefix = `PEL-${year}-`
  const lastSequence = students.reduce((highest, student) => {
    if (!student.id.startsWith(prefix)) return highest
    const sequence = Number(student.id.slice(prefix.length))
    return Number.isInteger(sequence) ? Math.max(highest, sequence) : highest
  }, 0)

  return `${prefix}${String(lastSequence + 1).padStart(4, '0')}`
}

export function formatDate(date: string) {
  return formatSystemDate(date)
}

export function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}
