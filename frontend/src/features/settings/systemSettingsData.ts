export const SETTINGS_STORAGE_KEY = 'pak-euro-links-system-settings-v1'
export const SETTINGS_UPDATED_EVENT = 'pak-euro-links-settings-updated'
export const DEMO_DATA_UPDATED_EVENT = 'pak-euro-links-demo-data-updated'

export function dispatchDemoDataUpdated() {
  window.dispatchEvent(new Event(DEMO_DATA_UPDATED_EVENT))
}

export const HOME_PAGES = [
  'Dashboard',
  'Students',
  'Leads & Enquiries',
  'Applications',
  'Documents',
  'Tasks & Follow-ups',
  'Employees',
  'Reports',
  'Settings',
] as const

export type HomePage = (typeof HOME_PAGES)[number]

export type NotificationPreferences = {
  newLeadAssignments: boolean
  newStudentAssignments: boolean
  upcomingFollowUps: boolean
  overdueTasks: boolean
  applicationStatusUpdates: boolean
  documentStatusUpdates: boolean
}

export type GeneralSettings = {
  companyName: string
  logoDataUrl: string | null
  companyEmail: string
  contactNumber: string
  officeAddress: string
  websiteUrl: string
  language: 'English' | 'Urdu'
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD'
  timeZone: string
}

export type UserPreferences = {
  profileName: string
  email: string
  phone: string
  profilePhotoDataUrl: string | null
  defaultHomePage: HomePage
  notifications: NotificationPreferences
}

export type SystemConfiguration = {
  countries: string[]
  universities: string[]
  degreeLevels: string[]
  intakes: string[]
  applicationStatuses: string[]
  leadSources: string[]
  leadStatuses: string[]
  documentCategories: string[]
  taskCategories: string[]
}

export type SystemSettingsStore = {
  general: GeneralSettings
  preferences: UserPreferences
  configuration: SystemConfiguration
}

export const configurationOptionGroups: {
  key: keyof SystemConfiguration
  label: string
  description: string
}[] = [
  {
    key: 'countries',
    label: 'Countries & destinations',
    description: 'Used by student, lead, application and document filters.',
  },
  {
    key: 'universities',
    label: 'Universities',
    description: 'Suggested university names in application forms.',
  },
  {
    key: 'degreeLevels',
    label: 'Degree levels',
    description: 'Available intended study levels in student and lead forms.',
  },
  {
    key: 'intakes',
    label: 'Intake names',
    description: 'Suggested intake names in application forms.',
  },
  {
    key: 'applicationStatuses',
    label: 'Application statuses',
    description: 'Status choices for application creation and updates.',
  },
  {
    key: 'leadSources',
    label: 'Lead sources',
    description: 'Source choices when capturing a new enquiry.',
  },
  {
    key: 'leadStatuses',
    label: 'Lead statuses',
    description: 'Status choices for lead records.',
  },
  {
    key: 'documentCategories',
    label: 'Document categories',
    description: 'Categories available when uploading student documents.',
  },
  {
    key: 'taskCategories',
    label: 'Task categories',
    description: 'Categories available when creating and filtering tasks.',
  },
]

export const DEFAULT_SYSTEM_SETTINGS: SystemSettingsStore = {
  general: {
    companyName: 'Pak Euro Links',
    logoDataUrl: null,
    companyEmail: '',
    contactNumber: '',
    officeAddress: '',
    websiteUrl: '',
    language: 'English',
    dateFormat: 'DD/MM/YYYY',
    timeZone: 'Asia/Karachi',
  },
  preferences: {
    profileName: 'Amina Rahman',
    email: 'amina.rahman@example.test',
    phone: 'Not provided (sample)',
    profilePhotoDataUrl: null,
    defaultHomePage: 'Dashboard',
    notifications: {
      newLeadAssignments: true,
      newStudentAssignments: true,
      upcomingFollowUps: true,
      overdueTasks: true,
      applicationStatusUpdates: true,
      documentStatusUpdates: true,
    },
  },
  configuration: {
    countries: [
      'United Kingdom',
      'Germany',
      'Netherlands',
      'Australia',
      'Canada',
      'Ireland',
      'Other',
    ],
    universities: [
      'University of Leeds',
      'Technical University of Munich',
      'Leiden University',
      'University of Birmingham',
      'University of Queensland',
      'University College Dublin',
    ],
    degreeLevels: ['Foundation', 'Diploma', 'Bachelor’s', 'Master’s', 'PhD'],
    intakes: ['Fall 2027', 'Spring 2027', 'Fall 2028', 'Spring 2028'],
    applicationStatuses: [
      'Not Started',
      'Documents Pending',
      'Ready to Apply',
      'Submitted',
      'Under Review',
      'Conditional Offer',
      'Unconditional Offer',
      'Rejected',
      'Withdrawn',
    ],
    leadSources: [
      'Website',
      'Facebook',
      'Instagram',
      'Referral',
      'Walk-in',
      'WhatsApp',
      'Other',
    ],
    leadStatuses: [
      'New',
      'Contacted',
      'Consultation Scheduled',
      'Interested',
      'Follow-up Required',
      'Converted',
      'Not Interested',
    ],
    documentCategories: [
      'Passport',
      'CNIC',
      'Matric Certificate',
      'Intermediate Certificate',
      'Bachelor’s Degree',
      'Transcript',
      'English Language Certificate (IELTS/PTE/TOEFL)',
      'CV',
      'Statement of Purpose',
      'Recommendation Letter',
      'Experience Letter',
      'Bank Statement',
      'Other',
    ],
    taskCategories: [
      'Student Follow-up',
      'Lead Follow-up',
      'Document Collection',
      'University Application',
      'Admission Follow-up',
      'Visa Process',
      'Meeting',
      'Internal Office Task',
      'Other',
    ],
  },
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const imageDataPattern = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/

function isNonEmptyString(value: unknown, maxLength: number) {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= maxLength
  )
}

function isOptionalImageData(value: unknown) {
  return (
    value === null ||
    (typeof value === 'string' &&
      value.length <= 700_000 &&
      imageDataPattern.test(value))
  )
}

function isStringList(value: unknown) {
  if (!Array.isArray(value) || value.length === 0 || value.length > 100) {
    return false
  }
  const items = value as unknown[]
  return (
    items.every((item) => isNonEmptyString(item, 120)) &&
    new Set(items.map((item) => (item as string).trim().toLowerCase())).size ===
      items.length
  )
}

export function isSystemSettingsStore(value: unknown): value is SystemSettingsStore {
  if (typeof value !== 'object' || value === null) return false
  const store = value as Record<string, unknown>
  const general = store.general as Record<string, unknown> | null
  const preferences = store.preferences as Record<string, unknown> | null
  const configuration = store.configuration as Record<string, unknown> | null
  if (!general || !preferences || !configuration) return false

  const notifications = preferences.notifications as
    | Record<string, unknown>
    | null
  const generalFieldsValid =
    isNonEmptyString(general.companyName, 120) &&
    isOptionalImageData(general.logoDataUrl) &&
    typeof general.companyEmail === 'string' &&
    (general.companyEmail === '' || emailPattern.test(general.companyEmail)) &&
    typeof general.contactNumber === 'string' &&
    general.contactNumber.length <= 40 &&
    typeof general.officeAddress === 'string' &&
    general.officeAddress.length <= 400 &&
    typeof general.websiteUrl === 'string' &&
    general.websiteUrl.length <= 200 &&
    (general.websiteUrl === '' ||
      (() => {
        try {
          const parsed = new URL(general.websiteUrl)
          return parsed.protocol === 'http:' || parsed.protocol === 'https:'
        } catch {
          return false
        }
      })()) &&
    (general.language === 'English' || general.language === 'Urdu') &&
    (general.dateFormat === 'DD/MM/YYYY' ||
      general.dateFormat === 'MM/DD/YYYY' ||
      general.dateFormat === 'YYYY-MM-DD') &&
    ['Asia/Karachi', 'UTC', 'Europe/London', 'Europe/Berlin'].includes(
      general.timeZone as string,
    )
  const preferencesValid =
    isNonEmptyString(preferences.profileName, 120) &&
    typeof preferences.email === 'string' &&
    (preferences.email === '' || emailPattern.test(preferences.email)) &&
    typeof preferences.phone === 'string' &&
    preferences.phone.length <= 40 &&
    isOptionalImageData(preferences.profilePhotoDataUrl) &&
    HOME_PAGES.includes(preferences.defaultHomePage as HomePage) &&
    Boolean(notifications) &&
    [
      'newLeadAssignments',
      'newStudentAssignments',
      'upcomingFollowUps',
      'overdueTasks',
      'applicationStatusUpdates',
      'documentStatusUpdates',
    ].every((key) => typeof notifications?.[key] === 'boolean')
  const configurationValid = configurationOptionGroups.every(({ key }) =>
    isStringList(configuration[key]),
  )

  return generalFieldsValid && preferencesValid && configurationValid
}

export function loadSystemSettings(): {
  store: SystemSettingsStore
  error: string | null
} {
  try {
    const serialized = window.localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (serialized === null) {
      return { store: DEFAULT_SYSTEM_SETTINGS, error: null }
    }

    const parsed: unknown = JSON.parse(serialized)
    if (!isSystemSettingsStore(parsed)) {
      return {
        store: DEFAULT_SYSTEM_SETTINGS,
        error: 'Saved system settings are invalid. Default settings are shown.',
      }
    }
    return { store: parsed, error: null }
  } catch (error) {
    const message =
      error instanceof SyntaxError
        ? 'Saved system settings contain invalid JSON. Default settings are shown.'
        : 'Browser storage could not read system settings. Changes may not persist.'
    return { store: DEFAULT_SYSTEM_SETTINGS, error: message }
  }
}

export function getSystemSettings() {
  return loadSystemSettings().store
}

export function getInitialHomePage(): HomePage {
  return getSystemSettings().preferences.defaultHomePage
}

export function persistSystemSettings(store: SystemSettingsStore) {
  if (!isSystemSettingsStore(store)) {
    return 'Settings contain invalid values and were not saved.'
  }

  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(store))
    window.dispatchEvent(new Event(SETTINGS_UPDATED_EVENT))
    return null
  } catch (error) {
    return error instanceof Error
      ? `Settings could not be saved to browser storage: ${error.message}`
      : 'Settings could not be saved to browser storage.'
  }
}

export function formatSystemDate(value: string) {
  if (!value) return '—'
  const [year, month, day] = value.slice(0, 10).split('-')
  if (!/^\d{4}$/.test(year ?? '') || !/^\d{2}$/.test(month ?? '') || !/^\d{2}$/.test(day ?? '')) {
    return value
  }

  const format = getSystemSettings().general.dateFormat
  if (format === 'MM/DD/YYYY') return `${month}/${day}/${year}`
  if (format === 'YYYY-MM-DD') return `${year}-${month}-${day}`
  return `${day}/${month}/${year}`
}

export function formatSystemDateTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return formatSystemDate(value)

  const { dateFormat, timeZone } = getSystemSettings().general
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ''
  const year = getPart('year')
  const month = getPart('month')
  const day = getPart('day')
  const dateText =
    dateFormat === 'MM/DD/YYYY'
      ? `${month}/${day}/${year}`
      : dateFormat === 'YYYY-MM-DD'
        ? `${year}-${month}-${day}`
        : `${day}/${month}/${year}`

  return `${dateText} · ${getPart('hour')}:${getPart('minute')}`
}
