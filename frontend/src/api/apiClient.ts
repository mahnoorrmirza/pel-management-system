import type {
  DashboardActivity,
  DashboardDeadlineItem,
  DashboardMetric,
  DashboardStatusSlice,
  DashboardSummary,
  DashboardTaskDueItem,
} from '../data/dashboardData'

export interface AuthenticatedRole {
  id: string
  key: string
  name: string
}

export interface AuthenticatedUser {
  id: string
  organizationId: string
  email: string
  firstName: string
  lastName: string
  phone: string | null
  mustChangePassword?: boolean
  roles: AuthenticatedRole[]
  permissions: string[]
}

export interface LoginCredentials {
  organizationSlug: string
  email: string
  password: string
}

export type AuthErrorCode =
  | 'TOKEN_EXPIRED'
  | 'SESSION_REVOKED'
  | 'SESSION_IDLE_EXPIRED'
  | 'SESSION_ABSOLUTE_LIMIT'
  | 'INVALID_TOKEN'

export interface UnauthorizedEvent {
  errorCode?: AuthErrorCode | string
  message: string
  sessionKey?: string | null
}

export interface LoginResponse {
  accessToken: string
  tokenType: 'Bearer'
  expiresIn: number
  sessionExpiresAt?: string
  sessionAbsoluteExpiresAt?: string
  user: AuthenticatedUser
}

export interface PaginationMeta {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface PaginatedResponse<T> {
  data: T[]
  pagination: PaginationMeta
}

export type StudentStatus =
  | 'New enquiry'
  | 'In progress'
  | 'Offer received'
  | 'Visa approved'
  | 'On hold'

export interface StudentApiRecord {
  id: string
  reference: string
  fullName: string
  email: string
  phone: string
  dateOfBirth: string
  city: string
  educationLevel: string
  previousQualification: string
  academicScore: string
  intendedDestination: string
  intendedDegree: string
  preferredSubject: string
  assignedEmployeeId: string | null
  createdByUserId?: string | null
  sourceLeadId?: string | null
  assignedEmployee: {
    id: string
    firstName: string
    lastName: string
    email: string
  } | null
  status: StudentStatus
  notes: string | null
  customFields?: Record<string, unknown> | null
  createdAt: string
  updatedAt: string
  academicHistory: {
    id: string
    qualification: string
    institution: string | null
    fieldOfStudy: string | null
    result: string
    completedAt: string | null
    createdAt: string
    updatedAt: string
  }[]
}

export interface StudentDetailApiRecord extends StudentApiRecord {
  applications?: {
    id: string
    reference: string
    country: string
    university: string
    program: string
    intake: string
    status: string
    visaStatus: string
    submissionDate: string | null
    updatedAt: string
  }[]
  documents?: {
    id: string
    category: string
    originalName: string
    mimeType: string
    sizeBytes: number
    status: string
    applicationId: string | null
    createdAt: string
  }[]
  tasks?: {
    id: string
    title: string
    category: string
    priority: string
    status: string
    dueAt: string
  }[]
  activity?: {
    id: string
    action: string
    entityType?: string | null
    entityId?: string | null
    metadata: unknown
    createdAt: string
    actor: { id: string; firstName: string; lastName: string } | null
  }[]
}

export interface StudentListQuery {
  page: number
  pageSize: number
  search?: string
  status?: StudentStatus
  intendedDestination?: string
  assignedEmployeeId?: string
  sortBy: 'createdAt' | 'fullName'
  sortOrder: 'asc' | 'desc'
}

export type StudentListResponse = PaginatedResponse<StudentApiRecord>

export interface StudentMutationPayload {
  reference?: string
  fullName: string
  email: string
  phone: string
  dateOfBirth: string
  city: string
  educationLevel: string
  previousQualification: string
  academicScore: string
  intendedDestination: string
  intendedDegree: string
  preferredSubject: string
  assignedEmployeeId?: string | null
  notes?: string
  status?: StudentStatus
  customFields?: Record<string, unknown> | null
}

export interface LeadApiRecord {
  id: string
  reference: string
  fullName: string
  phone: string
  email: string
  city: string
  intendedDestination: string
  intendedDegree: string
  preferredSubject: string
  currentEducation: string
  academicScore: string
  englishProficiency: string | null
  source: string
  status: string
  assignedEmployeeId: string | null
  createdByUserId: string | null
  enquiryDate: string
  followUpDate: string | null
  followUpTaskId: string | null
  notes: string | null
  convertedStudentId: string | null
  convertedAt: string | null
  createdAt: string
  updatedAt: string
  assignedEmployee: { id: string; firstName: string; lastName: string; email: string } | null
  convertedStudent: { id: string; reference: string; fullName: string } | null
  contactHistory: {
    id: string
    note: string
    followUpDate: string | null
    contactedAt: string
    author: { id: string; firstName: string; lastName: string } | null
  }[]
}

export interface ApplicationApiRecord {
  id: string
  reference: string
  studentId: string
  country: string
  university: string
  program: string
  intake: string
  status: string
  visaStatus: string
  offerDetails: string | null
  submissionDate: string | null
  assignedEmployeeId: string | null
  createdByUserId: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
  student: { id: string; reference: string; fullName: string; email: string; phone: string }
  assignedEmployee: { id: string; firstName: string; lastName: string; email: string } | null
  deadlines: { id: string; label: string; dueDate: string; createdAt: string }[]
  statusHistory: {
    id: string
    status: string
    note: string | null
    changedAt: string
    changedBy: { id: string; firstName: string; lastName: string } | null
  }[]
  updates: {
    id: string
    text: string
    createdAt: string
    createdBy: { id: string; firstName: string; lastName: string } | null
  }[]
  _count?: { documents: number; tasks: number }
}

export interface DocumentApiRecord {
  id: string
  studentId: string
  applicationId: string | null
  category: string
  originalName: string
  mimeType: string
  sizeBytes: number
  sha256: string
  storageProvider: string
  status: string
  description: string | null
  uploadedByUserId: string | null
  createdAt: string
  updatedAt: string
  student: { id: string; reference: string; fullName: string }
  application: { id: string; reference: string; university: string; program: string } | null
  uploadedBy: { id: string; firstName: string; lastName: string } | null
  statusHistory: {
    id: string
    status: string
    note: string | null
    changedAt: string
    changedBy: { id: string; firstName: string; lastName: string } | null
  }[]
  reviewNotes: {
    id: string
    note: string
    createdAt: string
    createdBy: { id: string; firstName: string; lastName: string } | null
  }[]
}

export interface TaskApiRecord {
  id: string
  title: string
  description: string | null
  category: string
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'
  dueAt: string
  completedAt: string | null
  notes: string | null
  studentId: string | null
  leadId: string | null
  applicationId: string | null
  assignedEmployeeId: string | null
  createdByUserId: string | null
  createdAt: string
  updatedAt: string
  student: { id: string; reference: string; fullName: string } | null
  lead: { id: string; reference: string; fullName: string } | null
  application: { id: string; reference: string; university: string; program: string } | null
  assignedEmployee: { id: string; firstName: string; lastName: string; email: string } | null
  createdBy: { id: string; firstName: string; lastName: string } | null
  statusHistory: {
    id: string
    status: string
    note: string | null
    changedAt: string
    changedBy: { id: string; firstName: string; lastName: string } | null
  }[]
  followUps: {
    id: string
    interactionType: string
    notes: string
    occurredAt: string
    nextFollowUpAt: string | null
    author: { id: string; firstName: string; lastName: string } | null
  }[]
}

export interface EmployeeApiRecord {
  id: string
  organizationId: string
  email: string
  firstName: string
  lastName: string
  phone: string | null
  jobTitle: string | null
  department: string | null
  joiningDate: string | null
  managerId: string | null
  mustChangePassword: boolean
  status: 'INVITED' | 'ACTIVE' | 'DEACTIVATED'
  deactivatedAt: string | null
  lastLoginAt: string | null
  createdAt: string
  updatedAt: string
  roles: AuthenticatedRole[]
}

export interface AssignableEmployeeApiRecord {
  id: string
  firstName: string
  lastName: string
  email: string
  jobTitle: string | null
  department: string | null
  status: 'INVITED' | 'ACTIVE' | 'DEACTIVATED'
}

export interface EmployeeDirectorySummary {
  id: string
  firstName: string
  lastName: string
  jobTitle: string | null
  department: string | null
}

export interface EmployeeDirectoryRecord {
  id: string
  firstName: string
  lastName: string
  email: string
  phone: string | null
  jobTitle: string | null
  department: string | null
  joiningDate: string | null
  managerId: string | null
  manager: EmployeeDirectorySummary | null
  status: 'INVITED' | 'ACTIVE' | 'DEACTIVATED'
  profilePhotoDataUrl: string | null
  roles: AuthenticatedRole[]
}

export interface EmployeeDirectoryProfileRecord extends EmployeeDirectoryRecord {
  directReports: EmployeeDirectorySummary[]
}

export interface RoleApiRecord {
  id: string
  organizationId: string
  name: string
  key: string
  description: string | null
  isSystem: boolean
  deactivatedAt: string | null
  memberCount?: number
  permissions: string[]
}

export interface PermissionApiRecord {
  id: string
  key: string
  name: string
  description: string | null
  category?: string
}

export interface SystemOptionApiRecord {
  id: string
  group: string
  label: string
  value: string
  sortOrder: number
  isBuiltIn: boolean
  isActive: boolean
  usageCount?: number
}

export interface NotificationApiRecord {
  id: string
  title: string
  message: string
  entityType: string | null
  entityId: string | null
  isRead: boolean
  readAt: string | null
  createdAt: string
}

export interface FavoriteApiRecord {
  id: string
  entityType: 'Student' | 'Lead' | 'Application' | 'Document' | 'Task'
  entityId: string
  label: string
  createdAt: string
}

export interface SavedFilterApiRecord {
  id: string
  module: 'students' | 'leads' | 'applications' | 'documents' | 'tasks'
  name: string
  filters: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

export interface RecentRecordViewApiRecord {
  id: string
  entityType: 'Student' | 'Lead' | 'Application' | 'Document' | 'Task'
  entityId: string
  label: string
  viewedAt: string
}

export interface ArchivedRecordApiRecord {
  entityType: 'student' | 'lead' | 'application' | 'task' | 'document'
  id: string
  reference: string | null
  title: string
  subtitle: string
  archivedAt: string
  archivedByUserId: string | null
  archivedByName: string | null
  parentArchived?: boolean
  linkedRecordArchived?: boolean
  linkedEntityType?: 'student' | 'lead'
  linkedEntityReference?: string
}

export interface CustomFieldApiRecord {
  id: string
  entityType: 'STUDENT'
  key: string
  label: string
  fieldType:
    | 'TEXT'
    | 'TEXTAREA'
    | 'NUMBER'
    | 'DATE'
    | 'SELECT'
    | 'MULTI_SELECT'
    | 'CHECKBOX'
    | 'EMAIL'
    | 'PHONE'
    | 'URL'
  options: string[] | null
  required: boolean
  sortOrder: number
  isActive: boolean
}

export interface SettingsPayload {
  organization: {
    id: string
    name: string
    slug: string
    settings: Record<string, unknown> | null
    updatedAt: string
  }
  preferences: Record<string, unknown>
  options: SystemOptionApiRecord[]
  customFields: CustomFieldApiRecord[]
}

export interface ReportsSummaryApi {
  range: { dateFrom: string | null; dateTo: string | null }
  overview: {
    totalStudents: number
    totalLeads: number
    convertedLeads: number
    conversionRate: number
    totalApplications: number
    overdueTasks: number
  }
  studentsByStatus: { label: string; count: number }[]
  leadsByStatus: { label: string; count: number }[]
  leadsBySource: { label: string; count: number }[]
  applicationsByStatus: { label: string; count: number }[]
  applicationsByCountry: { label: string; count: number }[]
  applicationsByUniversity: { label: string; count: number }[]
  applicationsByIntake: { label: string; count: number }[]
  applicationsByVisaStatus: { label: string; count: number }[]
  documentsByStatus: { label: string; count: number }[]
  tasksByStatus: { label: string; count: number }[]
  employeeWorkload: {
    id: string
    name: string
    jobTitle: string | null
    students: number
    applications: number
    openTasks: number
  }[]
}

export interface GlobalSearchResultApi {
  id: string
  type: 'student' | 'lead' | 'application' | 'document' | 'task' | 'employee'
  title: string
  subtitle: string
  badge: string
}

export type ApiErrorKind =
  | 'configuration'
  | 'http'
  | 'invalid-response'
  | 'network'
  | 'storage'

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status: number | null
  readonly errorCode?: string

  constructor(
    message: string,
    kind: ApiErrorKind,
    status: number | null = null,
    errorCode?: string,
  ) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
    this.errorCode = errorCode
  }
}

export interface SessionTokenStorage {
  getToken: () => string | null
  setToken: (token: string) => void
  clear: () => void
}

interface ApiClientOptions {
  baseUrl: string
  tokenStorage: SessionTokenStorage
  fetcher?: typeof fetch
  now?: () => number
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  authenticated?: boolean
  skipUnauthorizedHandler?: boolean
  skipProactiveRefresh?: boolean
  skipActivity?: boolean
  hasRetried?: boolean
}

const SESSION_TOKEN_KEY = 'pel.auth.access-token.v1'
const PROACTIVE_REFRESH_BUFFER_MS = 2 * 60 * 1000

function decodeBase64Url(input: string): string | null {
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/')
    const padLength = (4 - (normalized.length % 4)) % 4
    const padded = normalized + '='.repeat(padLength)
    return typeof atob === 'function' ? atob(padded) : null
  } catch {
    return null
  }
}

export function decodeJwtPayloadHint(
  token: string | null | undefined,
): { exp?: number; jti?: string } | null {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const decoded = decodeBase64Url(parts[1])
  if (!decoded) return null
  try {
    const parsed = JSON.parse(decoded) as unknown
    if (!isRecord(parsed)) return null
    return {
      exp: typeof parsed.exp === 'number' && Number.isFinite(parsed.exp) ? parsed.exp : undefined,
      jti: typeof parsed.jti === 'string' && parsed.jti.trim().length > 0 ? parsed.jti : undefined,
    }
  } catch {
    return null
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isAuthenticatedUser(value: unknown): value is AuthenticatedUser {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.organizationId === 'string' &&
    typeof value.email === 'string' &&
    typeof value.firstName === 'string' &&
    typeof value.lastName === 'string' &&
    (typeof value.phone === 'string' || value.phone === null) &&
    Array.isArray(value.roles) &&
    value.roles.every(
      (role) =>
        isRecord(role) &&
        typeof role.id === 'string' &&
        typeof role.key === 'string' &&
        typeof role.name === 'string',
    ) &&
    Array.isArray(value.permissions) &&
    value.permissions.every((permission) => typeof permission === 'string')
  )
}

function isDashboardMetric(value: unknown): value is DashboardMetric {
  return (
    isRecord(value) &&
    (value.status === 'available' ||
      value.status === 'not_connected' ||
      value.status === 'not_authorized') &&
    (value.status === 'available'
      ? typeof value.value === 'number' &&
        Number.isSafeInteger(value.value) &&
        value.value >= 0
      : value.value === null)
  )
}

function isDashboardActivity(value: unknown): value is DashboardActivity {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.person === 'string' &&
    typeof value.action === 'string' &&
    typeof value.subject === 'string' &&
    (value.entityType === undefined || value.entityType === null || typeof value.entityType === 'string') &&
    (value.entityId === undefined || value.entityId === null || typeof value.entityId === 'string') &&
    typeof value.occurredAt === 'string' &&
    Number.isFinite(Date.parse(value.occurredAt)) &&
    (value.tone === 'blue' || value.tone === 'green')
  )
}

function isStatusSlice(value: unknown): value is DashboardStatusSlice {
  return isRecord(value) && typeof value.status === 'string' && typeof value.count === 'number'
}

function isDeadlineItem(value: unknown): value is DashboardDeadlineItem {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.applicationId === 'string' &&
    typeof value.studentName === 'string' &&
    typeof value.university === 'string' &&
    typeof value.dueDate === 'string'
  )
}

function isTaskDueItem(value: unknown): value is DashboardTaskDueItem {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.dueAt === 'string' &&
    typeof value.isOverdue === 'boolean'
  )
}

function isDashboardSummary(value: unknown): value is DashboardSummary {
  return (
    isRecord(value) &&
    isRecord(value.metrics) &&
    isDashboardMetric(value.metrics.totalStudents) &&
    isDashboardMetric(value.metrics.activeApplications) &&
    isDashboardMetric(value.metrics.newEnquiries) &&
    isDashboardMetric(value.metrics.visaApproved) &&
    isRecord(value.applicationOverview) &&
    (value.applicationOverview.status === 'available' ||
      value.applicationOverview.status === 'not_authorized') &&
    Array.isArray(value.applicationOverview.breakdown) &&
    value.applicationOverview.breakdown.every(isStatusSlice) &&
    isRecord(value.upcomingDeadlines) &&
    Array.isArray(value.upcomingDeadlines.items) &&
    value.upcomingDeadlines.items.every(isDeadlineItem) &&
    isRecord(value.tasksDue) &&
    Array.isArray(value.tasksDue.items) &&
    value.tasksDue.items.every(isTaskDueItem) &&
    isRecord(value.recentActivity) &&
    (value.recentActivity.status === 'available' ||
      value.recentActivity.status === 'not_authorized') &&
    Array.isArray(value.recentActivity.activities) &&
    value.recentActivity.activities.every(isDashboardActivity)
  )
}

const studentStatusValues: StudentStatus[] = [
  'New enquiry',
  'In progress',
  'Offer received',
  'Visa approved',
  'On hold',
]

function isStudentApiRecord(value: unknown): value is StudentApiRecord {
  if (!isRecord(value)) return false
  const assignedEmployee = value.assignedEmployee
  const validAssignee =
    assignedEmployee === null ||
    (isRecord(assignedEmployee) &&
      typeof assignedEmployee.id === 'string' &&
      typeof assignedEmployee.firstName === 'string' &&
      typeof assignedEmployee.lastName === 'string' &&
      typeof assignedEmployee.email === 'string')

  return (
    typeof value.id === 'string' &&
    typeof value.reference === 'string' &&
    typeof value.fullName === 'string' &&
    typeof value.email === 'string' &&
    typeof value.phone === 'string' &&
    typeof value.dateOfBirth === 'string' &&
    typeof value.city === 'string' &&
    typeof value.educationLevel === 'string' &&
    typeof value.previousQualification === 'string' &&
    typeof value.academicScore === 'string' &&
    typeof value.intendedDestination === 'string' &&
    typeof value.intendedDegree === 'string' &&
    typeof value.preferredSubject === 'string' &&
    (typeof value.assignedEmployeeId === 'string' ||
      value.assignedEmployeeId === null) &&
    validAssignee &&
    typeof value.status === 'string' &&
    studentStatusValues.includes(value.status as StudentStatus) &&
    (typeof value.notes === 'string' || value.notes === null) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    Array.isArray(value.academicHistory)
  )
}

function isEmployeeApiRecord(value: unknown): value is EmployeeApiRecord {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.organizationId === 'string' &&
    typeof value.email === 'string' &&
    typeof value.firstName === 'string' &&
    typeof value.lastName === 'string' &&
    (typeof value.phone === 'string' || value.phone === null) &&
    (typeof value.jobTitle === 'string' || value.jobTitle === null) &&
    (typeof value.department === 'string' || value.department === null) &&
    (typeof value.joiningDate === 'string' || value.joiningDate === null) &&
    (typeof value.managerId === 'string' || value.managerId === null) &&
    typeof value.mustChangePassword === 'boolean' &&
    (value.status === 'INVITED' ||
      value.status === 'ACTIVE' ||
      value.status === 'DEACTIVATED') &&
    Array.isArray(value.roles)
  )
}

function isAssignableEmployeeApiRecord(
  value: unknown,
): value is AssignableEmployeeApiRecord {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.firstName === 'string' &&
    typeof value.lastName === 'string' &&
    typeof value.email === 'string' &&
    (typeof value.jobTitle === 'string' || value.jobTitle === null || value.jobTitle === undefined) &&
    (typeof value.department === 'string' || value.department === null || value.department === undefined) &&
    (value.status === 'INVITED' ||
      value.status === 'ACTIVE' ||
      value.status === 'DEACTIVATED')
  )
}

const PROFILE_PHOTO_DATA_URL_PATTERN =
  /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/
const MAX_PROFILE_PHOTO_DATA_URL_LENGTH = 2_800_000

export function isSafeProfilePhotoDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= MAX_PROFILE_PHOTO_DATA_URL_LENGTH &&
    PROFILE_PHOTO_DATA_URL_PATTERN.test(value)
  )
}

function isEmployeeDirectorySummary(
  value: unknown,
): value is EmployeeDirectorySummary {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.firstName === 'string' &&
    typeof value.lastName === 'string' &&
    (typeof value.jobTitle === 'string' || value.jobTitle === null) &&
    (typeof value.department === 'string' || value.department === null)
  )
}

function isAuthenticatedRoleSummary(value: unknown): value is AuthenticatedRole {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.key === 'string' &&
    typeof value.name === 'string'
  )
}

export function isEmployeeDirectoryRecord(
  value: unknown,
): value is EmployeeDirectoryRecord {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.firstName === 'string' &&
    typeof value.lastName === 'string' &&
    typeof value.email === 'string' &&
    (typeof value.phone === 'string' || value.phone === null) &&
    (typeof value.jobTitle === 'string' || value.jobTitle === null) &&
    (typeof value.department === 'string' || value.department === null) &&
    (typeof value.joiningDate === 'string' || value.joiningDate === null) &&
    (typeof value.managerId === 'string' || value.managerId === null) &&
    (value.manager === null || isEmployeeDirectorySummary(value.manager)) &&
    (value.status === 'INVITED' ||
      value.status === 'ACTIVE' ||
      value.status === 'DEACTIVATED') &&
    (value.profilePhotoDataUrl === null ||
      isSafeProfilePhotoDataUrl(value.profilePhotoDataUrl)) &&
    Array.isArray(value.roles) &&
    value.roles.every(isAuthenticatedRoleSummary)
  )
}

export function isEmployeeDirectoryProfileRecord(
  value: unknown,
): value is EmployeeDirectoryProfileRecord {
  return (
    isEmployeeDirectoryRecord(value) &&
    isRecord(value) &&
    Array.isArray(value.directReports) &&
    value.directReports.every(isEmployeeDirectorySummary)
  )
}

function isStudentListResponse(value: unknown): value is StudentListResponse {
  if (!isRecord(value) || !isRecord(value.pagination)) return false
  const { page, pageSize, total, totalPages } = value.pagination
  return (
    Array.isArray(value.data) &&
    value.data.every(isStudentApiRecord) &&
    Number.isInteger(page) &&
    Number(page) > 0 &&
    Number.isInteger(pageSize) &&
    Number(pageSize) > 0 &&
    Number.isInteger(total) &&
    Number(total) >= 0 &&
    Number.isInteger(totalPages) &&
    Number(totalPages) >= 0
  )
}

function createBrowserSessionStorage(): SessionTokenStorage {
  function getStorage(): Storage {
    if (typeof window === 'undefined') {
      throw new ApiError('Browser session storage is unavailable.', 'storage')
    }
    try {
      return window.sessionStorage
    } catch {
      throw new ApiError('Browser session storage is unavailable.', 'storage')
    }
  }

  return {
    getToken() {
      try {
        return getStorage().getItem(SESSION_TOKEN_KEY)
      } catch (error) {
        if (error instanceof ApiError) throw error
        throw new ApiError('Could not read the browser session.', 'storage')
      }
    },
    setToken(token) {
      try {
        getStorage().setItem(SESSION_TOKEN_KEY, token)
      } catch (error) {
        if (error instanceof ApiError) throw error
        throw new ApiError('Could not persist the browser session.', 'storage')
      }
    },
    clear() {
      try {
        getStorage().removeItem(SESSION_TOKEN_KEY)
      } catch (error) {
        if (error instanceof ApiError) throw error
        throw new ApiError('Could not clear the browser session.', 'storage')
      }
    },
  }
}

function getErrorCode(body: unknown): string | undefined {
  if (isRecord(body) && typeof body.errorCode === 'string' && body.errorCode.trim().length > 0) {
    return body.errorCode
  }
  return undefined
}

function getErrorMessage(body: unknown, status: number): string {
  if (isRecord(body)) {
    const message = body.message
    if (typeof message === 'string') return message
    if (Array.isArray(message) && message.every((item) => typeof item === 'string')) {
      return message.join(' ')
    }
  }

  if (status === 401) return 'Your session expired. Sign in again.'
  if (status === 403) return 'You don’t have permission to do that.'
  if (status >= 500) return 'Something went wrong on the server. Give it another try.'
  return 'That request didn’t go through. Check your details and try again.'
}

function toQueryString(params: Record<string, string | number | boolean | undefined | null>) {
  const sp = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      sp.set(key, String(value))
    }
  }
  const str = sp.toString()
  return str ? `?${str}` : ''
}

export function createApiClient({
  baseUrl,
  tokenStorage,
  fetcher = globalThis.fetch,
  now = () => Date.now(),
}: ApiClientOptions) {
  let unauthorizedHandler: ((event: UnauthorizedEvent) => void) | null = null
  let activityHandler: (() => void) | null = null
  let sessionRefreshedHandler: ((response: LoginResponse) => void) | null = null
  let refreshInFlight: Promise<LoginResponse> | null = null
  let tokenExpiresAtMs: number | null = null
  let lastTokenTtlMs = 15 * 60 * 1000
  let proactiveRefreshPaused = false

  function syncTokenExpiryHint(token: string | null, expiresInSeconds?: number) {
    if (!token) {
      tokenExpiresAtMs = null
      return
    }
    if (typeof expiresInSeconds === 'number' && Number.isFinite(expiresInSeconds) && expiresInSeconds > 0) {
      lastTokenTtlMs = expiresInSeconds * 1000
      tokenExpiresAtMs = now() + lastTokenTtlMs
      return
    }
    const hint = decodeJwtPayloadHint(token)
    if (hint?.exp !== undefined) {
      tokenExpiresAtMs = hint.exp * 1000
    }
  }

  function clearSessionAndNotify(event: UnauthorizedEvent) {
    const sessionKey =
      event.sessionKey !== undefined
        ? event.sessionKey
        : (decodeJwtPayloadHint(tokenStorage.getToken())?.jti ?? null)
    tokenExpiresAtMs = null
    try {
      tokenStorage.clear()
    } finally {
      unauthorizedHandler?.({ ...event, sessionKey })
    }
  }

  function getProactiveRefreshBufferMs(): number {
    return Math.min(PROACTIVE_REFRESH_BUFFER_MS, Math.max(1000, Math.floor(lastTokenTtlMs * 0.2)))
  }

  async function performRefresh(endpoint: 'auth/refresh' | 'auth/keepalive'): Promise<LoginResponse> {
    if (refreshInFlight) {
      return refreshInFlight
    }

    const tokenAtStart = tokenStorage.getToken()
    if (!tokenAtStart) {
      throw new ApiError('Your session expired. Sign in again.', 'http', 401, 'INVALID_TOKEN')
    }

    const promise = (async () => {
      const headers = new Headers({
        Accept: 'application/json',
        Authorization: `Bearer ${tokenAtStart}`,
      })
      let response: Response
      try {
        response = await fetcher(getRequestUrl(endpoint), {
          method: 'POST',
          headers,
        })
      } catch {
        throw new ApiError(
          'Could not reach the backend server. Check your connection and try again.',
          'network',
        )
      }

      const body = await readResponseBody(response)
      if (!response.ok) {
        const errorCode = getErrorCode(body)
        const message = getErrorMessage(body, response.status)
        if (response.status === 401) {
          const currentToken = tokenStorage.getToken()
          if (currentToken === tokenAtStart || !currentToken) {
            clearSessionAndNotify({ errorCode, message })
          }
        }
        throw new ApiError(message, 'http', response.status, errorCode)
      }

      if (
        !isRecord(body) ||
        typeof body.accessToken !== 'string' ||
        body.tokenType !== 'Bearer' ||
        typeof body.expiresIn !== 'number' ||
        !isAuthenticatedUser(body.user)
      ) {
        throw new ApiError('Invalid session refresh response from server.', 'invalid-response')
      }

      const typed = body as unknown as LoginResponse
      tokenStorage.setToken(typed.accessToken)
      syncTokenExpiryHint(typed.accessToken, typed.expiresIn)
      sessionRefreshedHandler?.(typed)
      return typed
    })()

    refreshInFlight = promise
    try {
      return await promise
    } finally {
      if (refreshInFlight === promise) {
        refreshInFlight = null
      }
    }
  }

  async function maybeProactivelyRefresh(token: string): Promise<string> {
    if (proactiveRefreshPaused) return token
    if (tokenExpiresAtMs === null) {
      const hint = decodeJwtPayloadHint(token)
      if (hint?.exp !== undefined) {
        tokenExpiresAtMs = hint.exp * 1000
      } else {
        return token
      }
    }
    if (tokenExpiresAtMs - now() > getProactiveRefreshBufferMs()) {
      return token
    }
    try {
      const refreshed = await performRefresh('auth/refresh')
      return refreshed.accessToken
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        throw error
      }
      return token
    }
  }

  function getRequestUrl(path: string): string {
    const normalizedBaseUrl = baseUrl.trim()
    if (!normalizedBaseUrl) {
      throw new ApiError(
        'Backend API URL is not configured. Set VITE_API_BASE_URL.',
        'configuration',
      )
    }

    let base: URL
    try {
      base = new URL(`${normalizedBaseUrl.replace(/\/+$/, '')}/`)
    } catch {
      throw new ApiError('VITE_API_BASE_URL must be a valid URL.', 'configuration')
    }

    if (base.protocol !== 'http:' && base.protocol !== 'https:') {
      throw new ApiError('VITE_API_BASE_URL must use HTTP or HTTPS.', 'configuration')
    }

    return new URL(path.replace(/^\/+/, ''), base).toString()
  }

  async function readResponseBody(response: Response): Promise<unknown> {
    const text = await response.text()
    if (!text) return undefined
    try {
      return JSON.parse(text) as unknown
    } catch {
      if (response.ok) {
        throw new ApiError(
          'The server returned an unexpected response.',
          'invalid-response',
          response.status,
        )
      }
      return undefined
    }
  }

  async function fetchAuthenticated(
    path: string,
    buildInit: (token: string | null) => RequestInit,
    options: RequestOptions = {},
    parseMode: 'json' | 'blob' = 'json',
  ): Promise<{ response: Response; body: unknown }> {
    const authenticated = options.authenticated !== false
    let token = authenticated ? tokenStorage.getToken() : null

    if (
      authenticated &&
      token &&
      !options.skipProactiveRefresh &&
      !options.hasRetried
    ) {
      token = await maybeProactivelyRefresh(token)
    }

    const requestUrl = getRequestUrl(path)
    let response: Response
    try {
      response = await fetcher(requestUrl, buildInit(token))
    } catch {
      throw new ApiError(
        'Could not reach the backend server. Check your connection and try again.',
        'network',
      )
    }

    if (response.ok) {
      if (authenticated && !options.skipActivity) {
        activityHandler?.()
      }
      const body = parseMode === 'json' ? await readResponseBody(response) : undefined
      return { response, body }
    }

    const body = await readResponseBody(response)
    const errorCode = getErrorCode(body)
    const message = getErrorMessage(body, response.status)

    if (response.status === 401 && token && !options.skipUnauthorizedHandler) {
      if (!options.hasRetried) {
        const latestToken = tokenStorage.getToken()
        const latestHint = latestToken ? decodeJwtPayloadHint(latestToken) : null
        const latestTokenUnexpired =
          latestHint?.exp === undefined || latestHint.exp * 1000 > now()
        if (latestToken && latestToken !== token && latestTokenUnexpired) {
          return fetchAuthenticated(
            path,
            buildInit,
            { ...options, hasRetried: true, skipProactiveRefresh: true },
            parseMode,
          )
        }
        if (errorCode === 'TOKEN_EXPIRED') {
          const refreshed = await performRefresh('auth/refresh')
          return fetchAuthenticated(
            path,
            () => buildInit(refreshed.accessToken),
            { ...options, hasRetried: true, skipProactiveRefresh: true },
            parseMode,
          )
        }
      }

      clearSessionAndNotify({ errorCode, message })
    }

    throw new ApiError(message, 'http', response.status, errorCode)
  }

  async function request<T>(
    path: string,
    options: RequestOptions = {},
  ): Promise<T> {
    const isFormData =
      typeof FormData !== 'undefined' && options.body instanceof FormData

    const { body } = await fetchAuthenticated(
      path,
      (token) => {
        const headers = new Headers({ Accept: 'application/json' })
        if (options.body !== undefined && !isFormData) {
          headers.set('Content-Type', 'application/json')
        }
        if (token) {
          headers.set('Authorization', `Bearer ${token}`)
        }
        return {
          method: options.method ?? 'GET',
          headers,
          body:
            options.body === undefined
              ? undefined
              : isFormData
                ? (options.body as FormData)
                : JSON.stringify(options.body),
        }
      },
      options,
      'json',
    )

    return body as T
  }

  return {
    hasSession() {
      return Boolean(tokenStorage.getToken())
    },

    clearLocalSession() {
      tokenExpiresAtMs = null
      tokenStorage.clear()
    },

    getSessionKey(): string | null {
      return decodeJwtPayloadHint(tokenStorage.getToken())?.jti ?? null
    },

    getTokenRemainingMs(): number | null {
      const token = tokenStorage.getToken()
      if (!token) return null
      if (tokenExpiresAtMs === null) {
        const hint = decodeJwtPayloadHint(token)
        if (hint?.exp !== undefined) {
          tokenExpiresAtMs = hint.exp * 1000
        } else {
          return null
        }
      }
      return Math.max(0, tokenExpiresAtMs - now())
    },

    setProactiveRefreshPaused(paused: boolean) {
      proactiveRefreshPaused = paused
    },

    onUnauthorized(handler: ((event: UnauthorizedEvent) => void) | null) {
      unauthorizedHandler = handler
      return () => {
        if (unauthorizedHandler === handler) unauthorizedHandler = null
      }
    },

    onActivity(handler: (() => void) | null) {
      activityHandler = handler
      return () => {
        if (activityHandler === handler) activityHandler = null
      }
    },

    onSessionRefreshed(handler: ((response: LoginResponse) => void) | null) {
      sessionRefreshedHandler = handler
      return () => {
        if (sessionRefreshedHandler === handler) sessionRefreshedHandler = null
      }
    },

    refreshSession(): Promise<LoginResponse> {
      return performRefresh('auth/refresh')
    },

    keepAlive(): Promise<LoginResponse> {
      return performRefresh('auth/keepalive')
    },

    // Auth
    async login(credentials: LoginCredentials): Promise<LoginResponse> {
      const response = await request<LoginResponse>('auth/login', {
        method: 'POST',
        authenticated: false,
        body: {
          organizationSlug: credentials.organizationSlug.trim().toLowerCase(),
          email: credentials.email.trim().toLowerCase(),
          password: credentials.password,
        },
      })

      if (
        !isRecord(response) ||
        typeof response.accessToken !== 'string' ||
        response.tokenType !== 'Bearer' ||
        typeof response.expiresIn !== 'number' ||
        !isAuthenticatedUser(response.user)
      ) {
        throw new ApiError('Invalid login response from server.', 'invalid-response')
      }

      tokenStorage.setToken(response.accessToken)
      syncTokenExpiryHint(response.accessToken, response.expiresIn)
      return response
    },

    async activateAccount(payload: {
      organizationSlug: string
      email: string
      temporaryPassword: string
      newPassword: string
    }): Promise<LoginResponse> {
      const response = await request<LoginResponse>('auth/activate', {
        method: 'POST',
        authenticated: false,
        body: {
          organizationSlug: payload.organizationSlug.trim().toLowerCase(),
          email: payload.email.trim().toLowerCase(),
          temporaryPassword: payload.temporaryPassword,
          newPassword: payload.newPassword,
        },
      })
      if (
        !isRecord(response) ||
        typeof response.accessToken !== 'string' ||
        !isAuthenticatedUser(response.user)
      ) {
        throw new ApiError('Invalid activation response from server.', 'invalid-response')
      }
      tokenStorage.setToken(response.accessToken)
      syncTokenExpiryHint(response.accessToken, response.expiresIn)
      return response
    },

    async me(): Promise<AuthenticatedUser> {
      const user = await request<unknown>('auth/me')
      if (!isAuthenticatedUser(user)) {
        throw new ApiError('Invalid user profile from server.', 'invalid-response')
      }
      return user
    },

    async changePassword(
      currentPassword: string,
      newPassword: string,
    ): Promise<{ success: true }> {
      const response = await request<unknown>('auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
        skipUnauthorizedHandler: true,
      })
      if (!isRecord(response) || response.success !== true) {
        throw new ApiError('Invalid password response from server.', 'invalid-response')
      }
      return { success: true }
    },

    async logout(): Promise<void> {
      try {
        if (tokenStorage.getToken()) {
          await request<{ success: true }>('auth/logout', {
            method: 'POST',
            skipProactiveRefresh: true,
            skipUnauthorizedHandler: true,
            skipActivity: true,
          })
        }
      } finally {
        tokenExpiresAtMs = null
        tokenStorage.clear()
      }
    },

    async forgotPassword(payload: {
      email: string
      organizationSlug?: string
    }): Promise<{ message: string }> {
      const response = await request<unknown>('auth/forgot-password', {
        method: 'POST',
        authenticated: false,
        body: {
          email: payload.email.trim().toLowerCase(),
          ...(payload.organizationSlug
            ? { organizationSlug: payload.organizationSlug.trim().toLowerCase() }
            : {}),
        },
      })
      if (isRecord(response) && typeof response.message === 'string') {
        return { message: response.message }
      }
      return {
        message:
          'If an account matches that email address, password recovery instructions will be provided by your administrator.',
      }
    },

    async resetPassword(token: string, newPassword: string): Promise<{ success: true }> {
      const response = await request<unknown>('auth/reset-password', {
        method: 'POST',
        authenticated: false,
        body: { token: token.trim(), newPassword },
      })
      if (!isRecord(response) || response.success !== true) {
        throw new ApiError('Invalid password reset response from server.', 'invalid-response')
      }
      return { success: true }
    },

    // Dashboard
    async getDashboardSummary(): Promise<DashboardSummary> {
      const summary = await request<unknown>('dashboard/summary')
      if (!isDashboardSummary(summary)) {
        throw new ApiError('Invalid dashboard summary from server.', 'invalid-response')
      }
      return summary
    },

    // Students
    async listStudents(query: StudentListQuery): Promise<StudentListResponse> {
      const qs = toQueryString({
        page: query.page,
        pageSize: query.pageSize,
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
        search: query.search,
        status: query.status,
        intendedDestination: query.intendedDestination,
        assignedEmployeeId: query.assignedEmployeeId,
      })
      const response = await request<unknown>(`students${qs}`)
      if (!isStudentListResponse(response)) {
        throw new ApiError('Invalid student list from server.', 'invalid-response')
      }
      return response
    },

    async getStudentDetail(studentId: string): Promise<StudentDetailApiRecord> {
      return request<StudentDetailApiRecord>(`students/${encodeURIComponent(studentId)}`)
    },

    async createStudent(payload: StudentMutationPayload): Promise<StudentApiRecord> {
      const response = await request<unknown>('students', { method: 'POST', body: payload })
      if (!isStudentApiRecord(response)) {
        throw new ApiError('Invalid student record from server.', 'invalid-response')
      }
      return response
    },

    async updateStudent(
      studentId: string,
      payload: Partial<StudentMutationPayload>,
    ): Promise<StudentApiRecord> {
      const response = await request<unknown>(
        `students/${encodeURIComponent(studentId)}`,
        { method: 'PATCH', body: payload },
      )
      if (!isStudentApiRecord(response)) {
        throw new ApiError('Invalid student record from server.', 'invalid-response')
      }
      return response
    },

    // Leads / Enquiries
    listLeads(query: {
      page?: number
      pageSize?: number
      search?: string
      status?: string
      source?: string
      intendedDestination?: string
      assignedEmployeeId?: string
      pipeline?:
        | 'uncontacted'
        | 'contacted'
        | 'followUpNeeded'
        | 'followUpDue'
        | 'interested'
        | 'qualified'
        | 'closed'
      sortBy?: string
      sortOrder?: 'asc' | 'desc'
    } = {}) {
      return request<PaginatedResponse<LeadApiRecord>>(`leads${toQueryString(query)}`)
    },
    getLeadsSummary() {
      return request<{
        total: number
        uncontacted: number
        contacted?: number
        followUpNeeded?: number
        followUpDue: number
        interested: number
        qualified: number
        closed: number
        statusCounts?: Record<string, number>
      }>('leads/summary')
    },
    findLeadDuplicates(query: { email?: string; phone?: string; excludeId?: string }) {
      return request<{
        leads: { id: string; reference: string; fullName: string; email: string; phone: string; status: string }[]
        students: { id: string; reference: string; fullName: string; email: string; phone: string; status: string }[]
      }>(`leads/duplicates${toQueryString(query)}`)
    },
    bulkUpdateLeads(payload: {
      leadIds: string[]
      status?: string
      assignedEmployeeId?: string | null
    }) {
      return request<{ updatedCount: number; skippedCount: number }>('leads/bulk', {
        method: 'POST',
        body: payload,
      })
    },
    getLead(leadId: string) {
      return request<LeadApiRecord>(`leads/${encodeURIComponent(leadId)}`)
    },
    createLead(payload: Record<string, unknown>) {
      return request<LeadApiRecord>('leads', { method: 'POST', body: payload })
    },
    updateLead(leadId: string, payload: Record<string, unknown>) {
      return request<LeadApiRecord>(`leads/${encodeURIComponent(leadId)}`, {
        method: 'PATCH',
        body: payload,
      })
    },
    addLeadFollowUp(leadId: string, payload: { note: string; followUpDate?: string; status?: string }) {
      return request<LeadApiRecord>(`leads/${encodeURIComponent(leadId)}/follow-ups`, {
        method: 'POST',
        body: payload,
      })
    },
    convertLead(leadId: string, payload: { dateOfBirth: string; educationLevel?: string; previousQualification?: string }) {
      return request<{ lead: LeadApiRecord; student: { id: string; reference: string; fullName: string } }>(
        `leads/${encodeURIComponent(leadId)}/convert`,
        { method: 'POST', body: payload },
      )
    },

    // Applications
    listApplications(query: {
      page?: number
      pageSize?: number
      search?: string
      status?: string
      visaStatus?: string
      country?: string
      intake?: string
      studentId?: string
      assignedEmployeeId?: string
      sortBy?: string
      sortOrder?: 'asc' | 'desc'
    } = {}) {
      return request<PaginatedResponse<ApplicationApiRecord>>(
        `applications${toQueryString(query)}`,
      )
    },
    getApplication(id: string) {
      return request<ApplicationApiRecord>(`applications/${encodeURIComponent(id)}`)
    },
    createApplication(payload: Record<string, unknown>) {
      return request<ApplicationApiRecord>('applications', { method: 'POST', body: payload })
    },
    updateApplication(id: string, payload: Record<string, unknown>) {
      return request<ApplicationApiRecord>(`applications/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: payload,
      })
    },
    addApplicationUpdate(id: string, text: string) {
      return request<ApplicationApiRecord>(
        `applications/${encodeURIComponent(id)}/updates`,
        { method: 'POST', body: { text } },
      )
    },

    // Documents
    listDocuments(query: {
      studentId?: string
      applicationId?: string
      category?: string
      status?: string
      search?: string
      page?: number
      pageSize?: number
    } = {}) {
      return request<PaginatedResponse<DocumentApiRecord>>(
        `documents${toQueryString(query)}`,
      )
    },
    getDocument(id: string) {
      return request<DocumentApiRecord>(`documents/${encodeURIComponent(id)}`)
    },
    uploadDocument(formData: FormData) {
      return request<DocumentApiRecord>('documents', { method: 'POST', body: formData })
    },
    async previewDocument(
      documentId: string,
      fallbackFilename?: string,
    ): Promise<{ blob: Blob; filename: string; contentType: string }> {
      const { response } = await fetchAuthenticated(
        `documents/${encodeURIComponent(documentId)}/preview`,
        (token) => {
          const headers = new Headers()
          if (token) headers.set('Authorization', `Bearer ${token}`)
          return { method: 'GET', headers }
        },
        {},
        'blob',
      )
      const disposition = response.headers.get('Content-Disposition') ?? ''
      const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(disposition)
      const basicMatch = /filename="([^"]+)"/i.exec(disposition)
      let filename = basicMatch ? basicMatch[1] : fallbackFilename || 'document'
      if (utf8Match) {
        try {
          filename = decodeURIComponent(utf8Match[1])
        } catch {
          filename = basicMatch ? basicMatch[1] : fallbackFilename || 'document'
        }
      }
      const contentType = (response.headers.get('Content-Type') ?? '')
        .split(';')[0]
        .trim()
        .toLowerCase()
      return { blob: await response.blob(), filename, contentType }
    },
    async downloadDocument(
      documentId: string,
      fallbackFilename?: string,
    ): Promise<{ blob: Blob; filename: string }> {
      const { response } = await fetchAuthenticated(
        `documents/${encodeURIComponent(documentId)}/download`,
        (token) => {
          const headers = new Headers()
          if (token) headers.set('Authorization', `Bearer ${token}`)
          return { method: 'GET', headers }
        },
        {},
        'blob',
      )
      const disposition = response.headers.get('Content-Disposition') ?? ''
      const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(disposition)
      const basicMatch = /filename="([^"]+)"/i.exec(disposition)
      let filename = basicMatch ? basicMatch[1] : fallbackFilename || 'document'
      if (utf8Match) {
        try {
          filename = decodeURIComponent(utf8Match[1])
        } catch {
          filename = basicMatch ? basicMatch[1] : fallbackFilename || 'document'
        }
      }
      return { blob: await response.blob(), filename }
    },
    updateDocument(id: string, payload: Record<string, unknown>) {
      return request<DocumentApiRecord>(`documents/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: payload,
      })
    },
    addDocumentNote(id: string, note: string) {
      return request<DocumentApiRecord>(`documents/${encodeURIComponent(id)}/notes`, {
        method: 'POST',
        body: { note },
      })
    },
    deleteDocument(id: string) {
      return request<{ deleted: true; id: string; fileCleanupWarning?: boolean }>(
        `documents/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      )
    },

    // Tasks & Follow-ups
    listTasks(query: {
      view?: string
      status?: string
      priority?: string
      category?: string
      studentId?: string
      leadId?: string
      applicationId?: string
      assignedEmployeeId?: string
      search?: string
      page?: number
      pageSize?: number
      sortOrder?: 'asc' | 'desc'
    } = {}) {
      return request<PaginatedResponse<TaskApiRecord>>(`tasks${toQueryString(query)}`)
    },
    getTask(id: string) {
      return request<TaskApiRecord>(`tasks/${encodeURIComponent(id)}`)
    },
    createTask(payload: Record<string, unknown>) {
      return request<TaskApiRecord>('tasks', { method: 'POST', body: payload })
    },
    updateTask(id: string, payload: Record<string, unknown>) {
      return request<TaskApiRecord>(`tasks/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: payload,
      })
    },
    completeTask(id: string, note?: string) {
      return request<TaskApiRecord>(`tasks/${encodeURIComponent(id)}/complete`, {
        method: 'POST',
        body: note ? { note } : {},
      })
    },
    listFollowUps(query: {
      studentId?: string
      leadId?: string
      taskId?: string
      page?: number
      pageSize?: number
    } = {}) {
      return request<
        PaginatedResponse<{
          id: string
          taskId: string | null
          studentId: string | null
          leadId: string | null
          interactionType: string
          notes: string
          occurredAt: string
          nextFollowUpAt: string | null
          nextFollowUpCompleted: boolean
          author: { id: string; firstName: string; lastName: string } | null
          student: { id: string; reference: string; fullName: string } | null
          lead: { id: string; reference: string; fullName: string } | null
          task: { id: string; title: string; status: string } | null
        }>
      >(`tasks/follow-ups${toQueryString(query)}`)
    },
    createFollowUp(payload: Record<string, unknown>) {
      return request<unknown>('tasks/follow-ups', { method: 'POST', body: payload })
    },

    // Employees
    async listEmployees(): Promise<EmployeeApiRecord[]> {
      const response = await request<unknown>('employees')
      if (!Array.isArray(response) || !response.every(isEmployeeApiRecord)) {
        throw new ApiError('Invalid employee list from server.', 'invalid-response')
      }
      return response
    },
    async listEmployeeDirectory(search?: string): Promise<EmployeeDirectoryRecord[]> {
      const trimmed = search?.trim()
      const response = await request<unknown>(
        `employees/directory${toQueryString({ search: trimmed || undefined })}`,
      )
      if (!Array.isArray(response) || !response.every(isEmployeeDirectoryRecord)) {
        throw new ApiError('Invalid employee directory response from server.', 'invalid-response')
      }
      return response
    },
    async getEmployeeDirectoryProfile(
      id: string,
    ): Promise<EmployeeDirectoryProfileRecord> {
      const response = await request<unknown>(
        `employees/directory/${encodeURIComponent(id)}`,
      )
      if (!isEmployeeDirectoryProfileRecord(response)) {
        throw new ApiError('Invalid employee profile response from server.', 'invalid-response')
      }
      return response
    },
    createEmployee(payload: Record<string, unknown>) {
      return request<EmployeeApiRecord>('employees', { method: 'POST', body: payload })
    },
    updateEmployeeProfile(id: string, payload: Record<string, unknown>) {
      return request<EmployeeApiRecord>(`employees/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: payload,
      })
    },
    updateEmployeeStatus(id: string, status: 'ACTIVE' | 'DEACTIVATED') {
      return request<EmployeeApiRecord>(`employees/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: { status },
      })
    },
    updateEmployeeRoles(id: string, roleIds: string[]) {
      return request<EmployeeApiRecord>(`employees/${encodeURIComponent(id)}/roles`, {
        method: 'PATCH',
        body: { roleIds },
      })
    },
    setEmployeeTemporaryPassword(id: string, temporaryPassword: string) {
      return request<EmployeeApiRecord>(
        `employees/${encodeURIComponent(id)}/temporary-password`,
        { method: 'PATCH', body: { temporaryPassword } },
      )
    },

    // Roles & Permissions
    listRoles() {
      return request<RoleApiRecord[]>('roles')
    },
    listPermissions() {
      return request<PermissionApiRecord[]>('roles/permissions')
    },
    createRole(payload: { name: string; key: string; description?: string; permissionKeys?: string[] }) {
      return request<RoleApiRecord>('roles', { method: 'POST', body: payload })
    },
    updateRole(id: string, payload: { name?: string; description?: string; deactivated?: boolean }) {
      return request<RoleApiRecord>(`roles/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: payload,
      })
    },
    updateRolePermissions(id: string, permissionKeys: string[]) {
      return request<RoleApiRecord>(`roles/${encodeURIComponent(id)}/permissions`, {
        method: 'PUT',
        body: { permissionKeys },
      })
    },

    // Settings
    getSettings() {
      return request<SettingsPayload>('settings')
    },
    updateOrganizationSettings(payload: { name?: string; settings?: Record<string, unknown> }) {
      return request<SettingsPayload['organization']>('settings/organization', {
        method: 'PATCH',
        body: payload,
      })
    },
    updateUserPreferences(preferences: Record<string, unknown>) {
      return request<Record<string, unknown>>('settings/preferences', {
        method: 'PATCH',
        body: { preferences },
      })
    },
    createSystemOption(payload: { group: string; label: string; value?: string; sortOrder?: number }) {
      return request<SystemOptionApiRecord>('settings/options', {
        method: 'POST',
        body: payload,
      })
    },
    updateSystemOption(id: string, payload: { label?: string; sortOrder?: number; isActive?: boolean }) {
      return request<SystemOptionApiRecord>(`settings/options/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: payload,
      })
    },
    deleteSystemOption(id: string) {
      return request<{ deleted: true; id: string }>(
        `settings/options/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      )
    },
    createCustomField(payload: Record<string, unknown>) {
      return request<CustomFieldApiRecord>('settings/custom-fields', {
        method: 'POST',
        body: payload,
      })
    },
    updateCustomField(id: string, payload: Record<string, unknown>) {
      return request<CustomFieldApiRecord>(
        `settings/custom-fields/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: payload },
      )
    },
    deleteCustomField(id: string) {
      return request<{ deleted: true; id: string }>(
        `settings/custom-fields/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      )
    },

    // Activity
    listActivity(query: { entityType?: string; entityId?: string; page?: number; pageSize?: number } = {}) {
      return request<
        PaginatedResponse<{
          id: string
          action: string
          entityType: string
          entityId: string | null
          metadata: unknown
          createdAt: string
          actor: { id: string; firstName: string; lastName: string; email: string } | null
        }>
      >(`activity${toQueryString(query)}`)
    },

    // Reports
    getReportsSummary(dateFrom?: string, dateTo?: string) {
      return request<ReportsSummaryApi>(
        `reports/summary${toQueryString({ dateFrom, dateTo })}`,
      )
    },

    // Notifications (DB-backed)
    listNotifications(query: { unreadOnly?: boolean; page?: number; pageSize?: number } = {}) {
      return request<{
        data: NotificationApiRecord[]
        unreadCount: number
        meta: { page: number; pageSize: number; total: number; totalPages: number }
      }>(`notifications${toQueryString(query)}`)
    },
    markNotificationRead(id: string) {
      return request<NotificationApiRecord>(`notifications/${encodeURIComponent(id)}/read`, {
        method: 'PATCH',
      })
    },
    markAllNotificationsRead() {
      return request<{ updated: number }>('notifications/mark-all-read', {
        method: 'POST',
      })
    },

    // Workspace: favorites, saved filters, recently viewed
    listFavorites(entityType?: string) {
      return request<FavoriteApiRecord[]>(`workspace/favorites${toQueryString({ entityType })}`)
    },
    toggleFavorite(payload: { entityType: FavoriteApiRecord['entityType']; entityId: string; label?: string }) {
      return request<{ favorited: boolean; favorite?: FavoriteApiRecord; entityType?: string; entityId?: string }>(
        'workspace/favorites/toggle',
        { method: 'POST', body: payload },
      )
    },
    listSavedFilters(module?: string) {
      return request<SavedFilterApiRecord[]>(`workspace/saved-filters${toQueryString({ module })}`)
    },
    createSavedFilter(payload: { module: SavedFilterApiRecord['module']; name: string; filters: Record<string, unknown> }) {
      return request<SavedFilterApiRecord>('workspace/saved-filters', {
        method: 'POST',
        body: payload,
      })
    },
    deleteSavedFilter(id: string) {
      return request<{ deleted: true; id: string }>(
        `workspace/saved-filters/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      )
    },
    listRecentRecords(entityType?: string) {
      return request<RecentRecordViewApiRecord[]>(`workspace/recent${toQueryString({ entityType })}`)
    },
    recordRecentView(payload: { entityType: RecentRecordViewApiRecord['entityType']; entityId: string; label?: string }) {
      return request<RecentRecordViewApiRecord>('workspace/recent', {
        method: 'POST',
        body: payload,
      })
    },
    clearRecentRecords() {
      return request<{ cleared: true; count: number }>('workspace/recent', {
        method: 'DELETE',
      })
    },

    // Centralized Trash / Safe Archive & Restore
    listArchived(query: { entityType?: string; search?: string; page?: number; pageSize?: number } = {}) {
      return request<{
        data: ArchivedRecordApiRecord[]
        meta: { page: number; pageSize: number; total: number; totalPages: number }
        documentMigrationPending?: boolean
        notice?: string
      }>(`trash${toQueryString(query)}`)
    },
    archiveRecord(entityType: ArchivedRecordApiRecord['entityType'], id: string) {
      return request<unknown>(`trash/${encodeURIComponent(entityType)}/${encodeURIComponent(id)}`, {
        method: 'POST',
      })
    },
    restoreRecord(entityType: ArchivedRecordApiRecord['entityType'], id: string) {
      return request<{
        parentArchived?: boolean
        linkedRecordArchived?: boolean
        linkedEntityType?: 'student' | 'lead'
        linkedEntityReference?: string
      }>(
        `trash/${encodeURIComponent(entityType)}/${encodeURIComponent(id)}/restore`,
        { method: 'POST' },
      )
    },
    permanentlyDeleteRecord(entityType: ArchivedRecordApiRecord['entityType'], id: string) {
      return request<{
        deleted: true
        entityType: ArchivedRecordApiRecord['entityType']
        id: string
        fileCleanupWarning?: boolean
      }>(
        `trash/${encodeURIComponent(entityType)}/${encodeURIComponent(id)}/permanent`,
        { method: 'DELETE' },
      )
    },
    emptyTrash(payload: {
      entityType?: ArchivedRecordApiRecord['entityType']
      confirm: 'EMPTY_TRASH'
    }) {
      return request<{
        deletedCount: number
        skippedCount: number
        deletedByType: Record<ArchivedRecordApiRecord['entityType'], number>
        skippedByType: Record<ArchivedRecordApiRecord['entityType'], number>
        fileCleanupWarnings: number
      }>('trash/empty', {
        method: 'POST',
        body: payload,
      })
    },

    // Exports (XLSX, CSV, PDF)
    async downloadExport(
      moduleName: 'students' | 'leads' | 'applications' | 'tasks' | 'reports',
      format: 'xlsx' | 'csv' | 'pdf',
      dateFrom?: string,
      dateTo?: string,
    ): Promise<{ blob: Blob; filename: string }> {
      const qs = toQueryString({ format, dateFrom, dateTo })
      const { response } = await fetchAuthenticated(
        `exports/${encodeURIComponent(moduleName)}${qs}`,
        (token) => {
          const headers = new Headers()
          if (token) headers.set('Authorization', `Bearer ${token}`)
          return { method: 'GET', headers }
        },
        {},
        'blob',
      )
      const disposition = response.headers.get('Content-Disposition') ?? ''
      const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(disposition)
      const basicMatch = /filename="([^"]+)"/i.exec(disposition)
      const filename = utf8Match
        ? decodeURIComponent(utf8Match[1])
        : basicMatch
          ? basicMatch[1]
          : `pel-${moduleName}.${format}`
      return { blob: await response.blob(), filename }
    },

    // Global search
    searchGlobal(q: string) {
      return request<{ query: string; results: GlobalSearchResultApi[] }>(
        `search${toQueryString({ q })}`,
      )
    },

    // Assignable active same-organization employees helper
    async listAssignableEmployees(
      permission?: string,
    ): Promise<AssignableEmployeeApiRecord[]> {
      try {
        const res = await request<unknown>(
          `employees/assignable${toQueryString({ permission })}`,
        )
        if (Array.isArray(res) && res.every(isAssignableEmployeeApiRecord)) {
          return res.filter((emp) => emp.status === 'ACTIVE')
        }
      } catch {
        // Fallback for older backends that do not yet expose /employees/assignable.
      }
      try {
        const res = await request<unknown>('employees')
        if (!Array.isArray(res) || !res.every(isEmployeeApiRecord)) return []
        return res
          .filter((emp) => emp.status === 'ACTIVE')
          .map((emp) => ({
            id: emp.id,
            firstName: emp.firstName,
            lastName: emp.lastName,
            email: emp.email,
            jobTitle: emp.jobTitle,
            department: emp.department,
            status: emp.status,
          }))
      } catch {
        return []
      }
    },

    request,
  }
}

export function validateApiBaseUrl(baseUrl: string): string | null {
  const normalized = baseUrl.trim()
  if (!normalized) {
    return 'Backend API URL is not configured. Set VITE_API_BASE_URL to a valid http:// or https:// backend URL.'
  }
  let parsed: URL
  try {
    parsed = new URL(`${normalized.replace(/\/+$/, '')}/`)
  } catch {
    return 'VITE_API_BASE_URL must be a valid URL.'
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return 'VITE_API_BASE_URL must use HTTP or HTTPS.'
  }
  return null
}

const hasViteEnv = typeof import.meta.env !== 'undefined'
const configuredApiBaseUrl = hasViteEnv
  ? String(import.meta.env.VITE_API_BASE_URL ?? '').trim()
  : ''

export const apiConfigurationError = validateApiBaseUrl(configuredApiBaseUrl)

export const apiClient = createApiClient({
  baseUrl: configuredApiBaseUrl,
  tokenStorage: createBrowserSessionStorage(),
})
