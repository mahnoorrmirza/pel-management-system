import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  apiClient,
  type CustomFieldApiRecord,
  type SettingsPayload,
  type SystemOptionApiRecord,
} from '../api/apiClient'
import { useAuth } from '../auth/AuthContext'
import { normalizePageName } from '../auth/navigation'

export type WorkspaceOptionGroup =
  | 'COUNTRIES'
  | 'UNIVERSITIES'
  | 'DEGREE_LEVELS'
  | 'INTAKES'
  | 'APPLICATION_STATUSES'
  | 'LEAD_SOURCES'
  | 'LEAD_STATUSES'
  | 'DOCUMENT_CATEGORIES'
  | 'TASK_CATEGORIES'

export interface OrganizationProfileSettings {
  logoDataUrl: string | null
  companyEmail: string
  contactNumber: string
  officeAddress: string
  websiteUrl: string
  language: 'English' | 'Urdu'
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD'
  timeZone: string
}

export interface UserNotificationPreferences {
  newLeadAssignments: boolean
  newStudentAssignments: boolean
  upcomingFollowUps: boolean
  overdueTasks: boolean
  applicationStatusUpdates: boolean
  documentStatusUpdates: boolean
}

export interface UserPreferenceValues {
  defaultHomePage: string
  displayName: string
  profilePhotoDataUrl: string | null
  notifications: UserNotificationPreferences
}

const DEFAULT_ORG_PROFILE: OrganizationProfileSettings = {
  logoDataUrl: null,
  companyEmail: '',
  contactNumber: '',
  officeAddress: '',
  websiteUrl: '',
  language: 'English',
  dateFormat: 'DD/MM/YYYY',
  timeZone: 'Asia/Karachi',
}

const DEFAULT_NOTIFICATIONS: UserNotificationPreferences = {
  newLeadAssignments: true,
  newStudentAssignments: true,
  upcomingFollowUps: true,
  overdueTasks: true,
  applicationStatusUpdates: true,
  documentStatusUpdates: true,
}

const DEFAULT_PREFERENCES: UserPreferenceValues = {
  defaultHomePage: 'Dashboard',
  displayName: '',
  profilePhotoDataUrl: null,
  notifications: DEFAULT_NOTIFICATIONS,
}

function extractOrgProfile(
  raw: Record<string, unknown> | null | undefined,
): OrganizationProfileSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_ORG_PROFILE
  const dateFormat =
    raw.dateFormat === 'MM/DD/YYYY' ||
    raw.dateFormat === 'YYYY-MM-DD' ||
    raw.dateFormat === 'DD/MM/YYYY'
      ? raw.dateFormat
      : 'DD/MM/YYYY'
  const language = raw.language === 'Urdu' ? 'Urdu' : 'English'
  const logoDataUrl =
    typeof raw.logoDataUrl === 'string' &&
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(raw.logoDataUrl)
      ? raw.logoDataUrl
      : null
  return {
    logoDataUrl,
    companyEmail: typeof raw.companyEmail === 'string' ? raw.companyEmail : '',
    contactNumber: typeof raw.contactNumber === 'string' ? raw.contactNumber : '',
    officeAddress: typeof raw.officeAddress === 'string' ? raw.officeAddress : '',
    websiteUrl: typeof raw.websiteUrl === 'string' ? raw.websiteUrl : '',
    language,
    dateFormat,
    timeZone: typeof raw.timeZone === 'string' && raw.timeZone.trim() ? raw.timeZone : 'Asia/Karachi',
  }
}

function extractUserPreferences(
  raw: Record<string, unknown> | null | undefined,
): UserPreferenceValues {
  if (!raw || typeof raw !== 'object') return DEFAULT_PREFERENCES
  const n = (raw.notifications ?? {}) as Record<string, unknown>
  const profilePhotoDataUrl =
    typeof raw.profilePhotoDataUrl === 'string' &&
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(raw.profilePhotoDataUrl)
      ? raw.profilePhotoDataUrl
      : null
  return {
    defaultHomePage:
      typeof raw.defaultHomePage === 'string' && raw.defaultHomePage.trim()
        ? normalizePageName(raw.defaultHomePage)
        : 'Dashboard',
    displayName: typeof raw.displayName === 'string' ? raw.displayName.trim() : '',
    profilePhotoDataUrl,
    notifications: {
      newLeadAssignments: typeof n.newLeadAssignments === 'boolean' ? n.newLeadAssignments : true,
      newStudentAssignments: typeof n.newStudentAssignments === 'boolean' ? n.newStudentAssignments : true,
      upcomingFollowUps: typeof n.upcomingFollowUps === 'boolean' ? n.upcomingFollowUps : true,
      overdueTasks: typeof n.overdueTasks === 'boolean' ? n.overdueTasks : true,
      applicationStatusUpdates:
        typeof n.applicationStatusUpdates === 'boolean' ? n.applicationStatusUpdates : true,
      documentStatusUpdates:
        typeof n.documentStatusUpdates === 'boolean' ? n.documentStatusUpdates : true,
    },
  }
}

interface WorkspaceSettingsContextValue {
  payload: SettingsPayload | null
  loading: boolean
  companyName: string
  orgProfile: OrganizationProfileSettings
  preferences: UserPreferenceValues
  options: SystemOptionApiRecord[]
  customFields: CustomFieldApiRecord[]
  getActiveOptions: (group: WorkspaceOptionGroup) => string[]
  getActiveStudentFields: () => CustomFieldApiRecord[]
  formatDate: (value: string | null | undefined) => string
  formatDateTime: (value: string | null | undefined) => string
  refreshSettings: () => Promise<void>
  setSettingsPayload: (next: SettingsPayload) => void
}

const WorkspaceSettingsContext = createContext<WorkspaceSettingsContextValue | null>(null)

export function WorkspaceSettingsProvider({ children }: { children: ReactNode }) {
  const { state } = useAuth()
  const [payload, setPayload] = useState<SettingsPayload | null>(null)
  const [loading, setLoading] = useState(false)

  const refreshSettings = useCallback(async () => {
    if (state.status !== 'authenticated') {
      setPayload(null)
      return
    }
    setLoading(true)
    try {
      const next = await apiClient.getSettings()
      setPayload(next)
    } catch {
      // Keep previous payload if transient refresh fails
    } finally {
      setLoading(false)
    }
  }, [state.status])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (state.status !== 'authenticated') {
        setPayload(null)
        return
      }
      void refreshSettings()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [state.status, state.user?.id, refreshSettings])

  const companyName = payload?.organization.name || 'Pak Euro Links'
  const orgProfile = useMemo(
    () => extractOrgProfile(payload?.organization.settings),
    [payload],
  )
  const preferences = useMemo(
    () => extractUserPreferences(payload?.preferences),
    [payload],
  )

  const getActiveOptions = useCallback(
    (group: WorkspaceOptionGroup) => {
      return (payload?.options ?? [])
        .filter((o) => o.group === group && o.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label))
        .map((o) => o.label)
    },
    [payload],
  )

  const getActiveStudentFields = useCallback(() => {
    return (payload?.customFields ?? [])
      .filter((f) => f.entityType === 'STUDENT' && f.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label))
  }, [payload])

  const formatDate = useCallback(
    (value: string | null | undefined) => {
      if (!value) return '—'
      const [year, month, day] = value.slice(0, 10).split('-')
      if (!/^\d{4}$/.test(year ?? '') || !/^\d{2}$/.test(month ?? '') || !/^\d{2}$/.test(day ?? '')) {
        return value
      }
      if (orgProfile.dateFormat === 'MM/DD/YYYY') return `${month}/${day}/${year}`
      if (orgProfile.dateFormat === 'YYYY-MM-DD') return `${year}-${month}-${day}`
      return `${day}/${month}/${year}`
    },
    [orgProfile.dateFormat],
  )

  const formatDateTime = useCallback(
    (value: string | null | undefined) => {
      if (!value) return '—'
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return formatDate(value)
      let parts: Intl.DateTimeFormatPart[]
      try {
        parts = new Intl.DateTimeFormat('en-GB', {
          timeZone: orgProfile.timeZone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
        }).formatToParts(date)
      } catch {
        parts = new Intl.DateTimeFormat('en-GB', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
        }).formatToParts(date)
      }
      const getPart = (type: Intl.DateTimeFormatPartTypes) =>
        parts.find((part) => part.type === type)?.value ?? ''
      const year = getPart('year')
      const month = getPart('month')
      const day = getPart('day')
      const dateText =
        orgProfile.dateFormat === 'MM/DD/YYYY'
          ? `${month}/${day}/${year}`
          : orgProfile.dateFormat === 'YYYY-MM-DD'
            ? `${year}-${month}-${day}`
            : `${day}/${month}/${year}`
      return `${dateText} · ${getPart('hour')}:${getPart('minute')}`
    },
    [formatDate, orgProfile.dateFormat, orgProfile.timeZone],
  )

  const value = useMemo<WorkspaceSettingsContextValue>(
    () => ({
      payload,
      loading,
      companyName,
      orgProfile,
      preferences,
      options: payload?.options ?? [],
      customFields: payload?.customFields ?? [],
      getActiveOptions,
      getActiveStudentFields,
      formatDate,
      formatDateTime,
      refreshSettings,
      setSettingsPayload: setPayload,
    }),
    [
      payload,
      loading,
      companyName,
      orgProfile,
      preferences,
      getActiveOptions,
      getActiveStudentFields,
      formatDate,
      formatDateTime,
      refreshSettings,
    ],
  )

  return (
    <WorkspaceSettingsContext.Provider value={value}>
      {children}
    </WorkspaceSettingsContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWorkspaceSettings(): WorkspaceSettingsContextValue {
  const ctx = useContext(WorkspaceSettingsContext)
  if (!ctx) {
    throw new Error('useWorkspaceSettings must be used inside WorkspaceSettingsProvider')
  }
  return ctx
}
