export type Statistic = {
  label: string
  value: string
  note: string
  icon: 'students' | 'applications' | 'enquiries' | 'leads' | 'tasks' | 'visa'
  trend?: string
  trendDirection?: 'up' | 'neutral'
}

import {
  APPLICATION_STORAGE_KEY,
  isApplicationRecord,
  sampleApplications,
} from '../features/applications/applicationData'
import {
  DOCUMENT_STORAGE_KEY,
  isDocumentRecord,
  sampleDocuments,
} from '../features/documents/documentData'
import {
  isLeadRecord,
  LEAD_STORAGE_KEY,
  sampleLeads,
} from '../features/leads/leadData'
import {
  isStudentRecord,
  sampleStudents,
  STUDENT_STORAGE_KEY,
} from '../features/students/studentData'

export type Application = {
  reference: string
  student: string
  initials: string
  destination: string
  program: string
  submitted: string
  status: 'Under review' | 'Documents needed' | 'Visa approved' | 'Offer received'
}

export type Activity = {
  initials: string
  person: string
  action: string
  subject: string
  time: string
  tone: 'gold' | 'blue' | 'green' | 'purple'
}

export const statistics: Statistic[] = [
  {
    label: 'Total Students',
    value: '1,284',
    note: 'Across all intakes',
    icon: 'students',
    trend: '+12.8%',
    trendDirection: 'up',
  },
  {
    label: 'Active Applications',
    value: '248',
    note: 'Currently in progress',
    icon: 'applications',
    trend: '+8.2%',
    trendDirection: 'up',
  },
  {
    label: 'New Enquiries',
    value: '36',
    note: 'Awaiting first response',
    icon: 'enquiries',
    trend: 'This month',
    trendDirection: 'neutral',
  },
  {
    label: 'Visa Approved',
    value: '92',
    note: 'For the current intake',
    icon: 'visa',
    trend: '+6.4%',
    trendDirection: 'up',
  },
]

export const applications: Application[] = [
  {
    reference: 'PEL-2026-0842',
    student: 'Ayesha Khan',
    initials: 'AK',
    destination: 'United Kingdom',
    program: 'MSc Business Analytics',
    submitted: '12 Nov 2026',
    status: 'Under review',
  },
  {
    reference: 'PEL-2026-0837',
    student: 'Hamza Siddiqui',
    initials: 'HS',
    destination: 'Germany',
    program: 'BSc Computer Science',
    submitted: '11 Nov 2026',
    status: 'Documents needed',
  },
  {
    reference: 'PEL-2026-0829',
    student: 'Maryam Iqbal',
    initials: 'MI',
    destination: 'Netherlands',
    program: 'MSc International Relations',
    submitted: '09 Nov 2026',
    status: 'Visa approved',
  },
  {
    reference: 'PEL-2026-0816',
    student: 'Omar Farooq',
    initials: 'OF',
    destination: 'United Kingdom',
    program: 'MBA',
    submitted: '07 Nov 2026',
    status: 'Offer received',
  },
]

export const activities: Activity[] = [
  {
    initials: 'SA',
    person: 'Sara Ahmed',
    action: 'uploaded documents for',
    subject: 'University of Leeds application',
    time: '12 min ago',
    tone: 'blue',
  },
  {
    initials: 'MK',
    person: 'Mariam Khalid',
    action: 'marked visa as approved for',
    subject: 'Maryam Iqbal',
    time: '48 min ago',
    tone: 'green',
  },
  {
    initials: 'UR',
    person: 'Usman Raza',
    action: 'added a new enquiry from',
    subject: 'Bilal Mahmood',
    time: '2 hours ago',
    tone: 'gold',
  },
  {
    initials: 'FN',
    person: 'Fatima Noor',
    action: 'scheduled a follow-up with',
    subject: 'Hamza Siddiqui',
    time: '3 hours ago',
    tone: 'purple',
  },
]

export type DashboardData = {
  statistics: Statistic[]
  applications: Application[]
  activities: Activity[]
}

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

export function loadDashboardData(): DashboardData {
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

  const activeApplications = applications.filter(
    (application) =>
      !['Rejected', 'Withdrawn', 'Unconditional Offer'].includes(application.status),
  ).length
  const newLeads = leads.filter((lead) => lead.status === 'New').length
  const visaApprovedStudents = students.filter(
    (student) => student.status === 'Visa approved',
  ).length

  const recentApplications = [...applications]
    .sort((first, second) =>
      (second.submissionDate || second.updatedAt).localeCompare(
        first.submissionDate || first.updatedAt,
      ),
    )
    .slice(0, 4)
    .map<Application>((application) => ({
      reference: application.id,
      student: application.studentName,
      initials: application.studentName
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join(''),
      destination: application.country,
      program: application.program,
      submitted: application.submissionDate
        ? application.submissionDate
        : 'Not submitted',
      status:
        application.status === 'Under Review'
          ? 'Under review'
          : application.status === 'Documents Pending'
            ? 'Documents needed'
            : application.status === 'Unconditional Offer'
              ? 'Offer received'
              : application.status === 'Conditional Offer'
                ? 'Offer received'
                : application.status === 'Rejected'
                  ? 'Documents needed'
                  : application.status === 'Withdrawn'
                    ? 'Documents needed'
                    : application.status === 'Submitted'
                      ? 'Under review'
                      : application.status === 'Ready to Apply'
                        ? 'Documents needed'
                        : 'Under review',
    }))

  const recentActivities: Activity[] = []
  applications
    .flatMap((application) =>
      application.statusHistory.map((entry) => ({
        occurredAt: entry.changedAt,
        activity: {
          initials: entry.changedBy
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part[0]?.toUpperCase() ?? '')
            .join(''),
          person: entry.changedBy,
          action: 'updated',
          subject: `${application.studentName}'s application to ${application.status}`,
          time: entry.changedAt,
          tone: 'blue' as const,
        },
      })),
    )
    .sort((first, second) => second.occurredAt.localeCompare(first.occurredAt))
    .slice(0, 4)
    .forEach((entry) => recentActivities.push(entry.activity))

  documents
    .slice()
    .sort((first, second) => second.uploadedAt.localeCompare(first.uploadedAt))
    .slice(0, 2)
    .forEach((document) =>
      recentActivities.push({
        initials: document.uploadedBy
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part[0]?.toUpperCase() ?? '')
          .join(''),
        person: document.uploadedBy,
        action: 'uploaded',
        subject: `${document.category} for ${document.studentName}`,
        time: document.uploadedAt,
        tone: 'green',
      }),
    )

  const dataStatistics: Statistic[] = [
    {
      label: 'Total Students',
      value: String(students.length),
      note: 'Registered in demo records',
      icon: 'students',
    },
    {
      label: 'Active Applications',
      value: String(activeApplications),
      note: 'Not rejected or withdrawn',
      icon: 'applications',
    },
    {
      label: 'New Enquiries',
      value: String(newLeads),
      note: 'New leads awaiting contact',
      icon: 'enquiries',
    },
    {
      label: 'Visa Approved',
      value: String(visaApprovedStudents),
      note: 'Students marked visa approved',
      icon: 'visa',
    },
  ]

  return {
    statistics: dataStatistics,
    applications: recentApplications,
    activities:
      recentActivities.length > 0
        ? recentActivities
            .sort((first, second) => second.time.localeCompare(first.time))
            .slice(0, 4)
        : activities,
  }
}
