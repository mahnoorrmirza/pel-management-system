import { employees } from '../students/studentData'
import {
  DEFAULT_SYSTEM_SETTINGS,
  formatSystemDate,
  getSystemSettings,
} from '../settings/systemSettingsData'
import type { Lead, LeadSource, LeadStatus } from './types'

export const LEAD_STORAGE_KEY = 'pak-euro-links-demo-leads-v1'

export const leadStatuses: LeadStatus[] =
  DEFAULT_SYSTEM_SETTINGS.configuration.leadStatuses

export const leadSources: LeadSource[] =
  DEFAULT_SYSTEM_SETTINGS.configuration.leadSources

export function getLeadStatuses() {
  return getSystemSettings().configuration.leadStatuses
}

export function getLeadSources() {
  return getSystemSettings().configuration.leadSources
}

export const leadEmployees = employees

export const sampleLeads: Lead[] = [
  {
    id: 'PEL-L-2026-0001',
    fullName: 'Hira Ahmed',
    phone: 'Not provided (sample)',
    email: 'hira.ahmed@example.test',
    city: 'Lahore',
    intendedDestination: 'United Kingdom',
    intendedDegree: 'Master’s',
    preferredSubject: 'Data Science',
    currentEducation: 'Bachelor’s',
    academicScore: '3.58 CGPA',
    englishProficiency: 'IELTS 7.0',
    source: 'Website',
    assignedEmployee: 'Sara Ahmed',
    enquiryDate: '2026-11-17',
    status: 'Follow-up Required',
    notes: 'Interested in September 2027 intake; asked for a shortlist of analytics programs.',
    followUpDate: '2026-11-16',
    contactHistory: [
      {
        id: 'lead-0001-contact-1',
        employee: 'Sara Ahmed',
        contactedAt: '2026-11-17T10:15:00',
        note: 'Discussed entry requirements and agreed to review a shortlist.',
        followUpDate: '2026-11-16',
      },
    ],
  },
  {
    id: 'PEL-L-2026-0002',
    fullName: 'Daniyal Raza',
    phone: 'Not provided (sample)',
    email: 'daniyal.raza@example.test',
    city: 'Karachi',
    intendedDestination: 'Germany',
    intendedDegree: 'Bachelor’s',
    preferredSubject: 'Computer Science',
    currentEducation: 'Higher Secondary',
    academicScore: '88%',
    englishProficiency: 'Not tested',
    source: 'Instagram',
    assignedEmployee: 'Usman Raza',
    enquiryDate: '2026-11-16',
    status: 'New',
    notes: 'Asked about English-taught programs and foundation options.',
    followUpDate: '2026-11-20',
    contactHistory: [],
  },
  {
    id: 'PEL-L-2026-0003',
    fullName: 'Noor Fatima',
    phone: 'Not provided (sample)',
    email: 'noor.fatima@example.test',
    city: 'Islamabad',
    intendedDestination: 'Netherlands',
    intendedDegree: 'Master’s',
    preferredSubject: 'International Relations',
    currentEducation: 'Bachelor’s',
    academicScore: '3.72 CGPA',
    englishProficiency: 'IELTS 7.5',
    source: 'Referral',
    assignedEmployee: 'Mariam Khalid',
    enquiryDate: '2026-11-14',
    status: 'Consultation Scheduled',
    notes: 'Referred by an alumna; consultation requested for this week.',
    followUpDate: '2026-11-19',
    contactHistory: [
      {
        id: 'lead-0003-contact-1',
        employee: 'Mariam Khalid',
        contactedAt: '2026-11-15T13:30:00',
        note: 'Introductory call completed. Video consultation scheduled.',
        followUpDate: '2026-11-19',
      },
    ],
  },
  {
    id: 'PEL-L-2026-0004',
    fullName: 'Taha Malik',
    phone: 'Not provided (sample)',
    email: 'taha.malik@example.test',
    city: 'Rawalpindi',
    intendedDestination: 'Australia',
    intendedDegree: 'Master’s',
    preferredSubject: 'Public Health',
    currentEducation: 'Bachelor’s',
    academicScore: '3.41 CGPA',
    englishProficiency: 'PTE 66',
    source: 'Walk-in',
    assignedEmployee: 'Fatima Noor',
    enquiryDate: '2026-11-12',
    status: 'Interested',
    notes: 'Prefers universities with a February intake and scholarship options.',
    followUpDate: '2026-11-21',
    contactHistory: [
      {
        id: 'lead-0004-contact-1',
        employee: 'Fatima Noor',
        contactedAt: '2026-11-13T11:00:00',
        note: 'Reviewed two public health programs and discussed scholarships.',
        followUpDate: '2026-11-21',
      },
    ],
  },
  {
    id: 'PEL-L-2026-0005',
    fullName: 'Mehak Siddiqui',
    phone: 'Not provided (sample)',
    email: 'mehak.siddiqui@example.test',
    city: 'Peshawar',
    intendedDestination: 'Ireland',
    intendedDegree: 'Master’s',
    preferredSubject: 'Digital Marketing',
    currentEducation: 'Bachelor’s',
    academicScore: '81%',
    englishProficiency: 'IELTS 6.5',
    source: 'WhatsApp',
    assignedEmployee: 'Sara Ahmed',
    enquiryDate: '2026-11-10',
    status: 'Contacted',
    notes: 'Requested a fee estimate and details about graduate work options.',
    followUpDate: '',
    contactHistory: [
      {
        id: 'lead-0005-contact-1',
        employee: 'Sara Ahmed',
        contactedAt: '2026-11-11T09:45:00',
        note: 'Sent an initial program and tuition overview by email.',
        followUpDate: '',
      },
    ],
  },
  {
    id: 'PEL-L-2026-0006',
    fullName: 'Abdullah Javed',
    phone: 'Not provided (sample)',
    email: 'abdullah.javed@example.test',
    city: 'Lahore',
    intendedDestination: 'Canada',
    intendedDegree: 'Bachelor’s',
    preferredSubject: 'Mechanical Engineering',
    currentEducation: 'Higher Secondary',
    academicScore: '84%',
    englishProficiency: 'Duolingo 125',
    source: 'Facebook',
    assignedEmployee: 'Usman Raza',
    enquiryDate: '2026-11-08',
    status: 'Not Interested',
    notes: 'Paused plans until the next academic year.',
    followUpDate: '',
    contactHistory: [
      {
        id: 'lead-0006-contact-1',
        employee: 'Usman Raza',
        contactedAt: '2026-11-09T15:20:00',
        note: 'Student decided to revisit the plan next year.',
        followUpDate: '',
      },
    ],
  },
]

export function isLeadRecord(value: unknown): value is Lead {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  const configuration = getSystemSettings().configuration

  return (
    [
      'id',
      'fullName',
      'phone',
      'email',
      'city',
      'intendedDestination',
      'intendedDegree',
      'preferredSubject',
      'currentEducation',
      'academicScore',
      'englishProficiency',
      'source',
      'assignedEmployee',
      'enquiryDate',
      'status',
      'notes',
      'followUpDate',
    ].every((field) => typeof record[field] === 'string') &&
    configuration.leadSources.includes(record.source as string) &&
    configuration.leadStatuses.includes(record.status as string) &&
    Array.isArray(record.contactHistory)
  )
}

export function createLeadId(leads: Lead[], year = new Date().getFullYear()) {
  const prefix = `PEL-L-${year}-`
  const lastSequence = leads.reduce((highest, lead) => {
    if (!lead.id.startsWith(prefix)) return highest
    const sequence = Number(lead.id.slice(prefix.length))
    return Number.isInteger(sequence) ? Math.max(highest, sequence) : highest
  }, 0)

  return `${prefix}${String(lastSequence + 1).padStart(4, '0')}`
}

export function getLocalDate() {
  const today = new Date()
  return [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-')
}

export function formatLeadDate(value: string) {
  return formatSystemDate(value)
}

export function isFollowUpOverdue(lead: Lead, today = getLocalDate()) {
  return (
    Boolean(lead.followUpDate) &&
    lead.followUpDate < today &&
    lead.status !== 'Converted' &&
    lead.status !== 'Not Interested'
  )
}

export function getInitialNewLeadCount() {
  try {
    const stored = window.localStorage.getItem(LEAD_STORAGE_KEY)
    if (stored === null) {
      return sampleLeads.filter((lead) => lead.status === 'New').length
    }

    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed) || !parsed.every(isLeadRecord)) {
      return sampleLeads.filter((lead) => lead.status === 'New').length
    }

    return parsed.filter((lead: Lead) => lead.status === 'New').length
  } catch {
    return sampleLeads.filter((lead) => lead.status === 'New').length
  }
}
