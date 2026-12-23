import type {
  DashboardActivity,
  DashboardMetric,
  DashboardSummary,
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
  roles: AuthenticatedRole[]
  permissions: string[]
}

export interface LoginCredentials {
  organizationSlug: string
  email: string
  password: string
}

export interface LoginResponse {
  accessToken: string
  tokenType: 'Bearer'
  expiresIn: number
  user: AuthenticatedUser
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
  assignedEmployee: {
    id: string
    firstName: string
    lastName: string
    email: string
  } | null
  status: StudentStatus
  notes: string | null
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

export interface StudentListQuery {
  page: number
  pageSize: number
  search?: string
  status?: StudentStatus
  intendedDestination?: string
  sortBy: 'createdAt' | 'fullName'
  sortOrder: 'asc' | 'desc'
}

export interface StudentListResponse {
  data: StudentApiRecord[]
  pagination: {
    page: number
    pageSize: number
    total: number
    totalPages: number
  }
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

export interface StudentMutationPayload {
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
  notes?: string
  status?: StudentStatus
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

  constructor(
    message: string,
    kind: ApiErrorKind,
    status: number | null = null,
  ) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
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
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  authenticated?: boolean
}

const SESSION_TOKEN_KEY = 'pel.auth.access-token.v1'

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
    typeof value.occurredAt === 'string' &&
    Number.isFinite(Date.parse(value.occurredAt)) &&
    (value.tone === 'blue' || value.tone === 'green')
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
    value.applicationOverview.status === 'not_connected' &&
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
    Array.isArray(value.academicHistory) &&
    value.academicHistory.every(
      (record) =>
        isRecord(record) &&
        typeof record.id === 'string' &&
        typeof record.qualification === 'string' &&
        (typeof record.institution === 'string' ||
          record.institution === null) &&
        (typeof record.fieldOfStudy === 'string' ||
          record.fieldOfStudy === null) &&
        typeof record.result === 'string' &&
        (typeof record.completedAt === 'string' ||
          record.completedAt === null) &&
        typeof record.createdAt === 'string' &&
        typeof record.updatedAt === 'string',
    )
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
    (typeof value.deactivatedAt === 'string' ||
      value.deactivatedAt === null) &&
    (typeof value.lastLoginAt === 'string' || value.lastLoginAt === null) &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string' &&
    Array.isArray(value.roles) &&
    value.roles.every(
      (role) =>
        isRecord(role) &&
        typeof role.id === 'string' &&
        typeof role.key === 'string' &&
        typeof role.name === 'string',
    )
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
      throw new ApiError(
        'Browser session storage is unavailable.',
        'storage',
      )
    }

    try {
      return window.sessionStorage
    } catch {
      throw new ApiError(
        'Browser session storage is unavailable.',
        'storage',
      )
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

function getErrorMessage(body: unknown, status: number): string {
  if (isRecord(body)) {
    const message = body.message
    if (typeof message === 'string') return message
    if (
      Array.isArray(message) &&
      message.every((item) => typeof item === 'string')
    ) {
      return message.join(' ')
    }
  }

  if (status === 401) return 'Your session is no longer valid. Sign in again.'
  if (status === 403) return 'You do not have permission to do that.'
  if (status >= 500) return 'The server could not complete the request.'
  return 'The request could not be completed.'
}

export function createApiClient({
  baseUrl,
  tokenStorage,
  fetcher = globalThis.fetch,
}: ApiClientOptions) {
  let unauthorizedHandler: (() => void) | null = null

  function getRequestUrl(path: string): string {
    const normalizedBaseUrl = baseUrl.trim()
    if (!normalizedBaseUrl) {
      throw new ApiError(
        'Set VITE_API_BASE_URL to the backend API base URL.',
        'configuration',
      )
    }

    let base: URL
    try {
      base = new URL(`${normalizedBaseUrl.replace(/\/+$/, '')}/`)
    } catch {
      throw new ApiError(
        'VITE_API_BASE_URL must be a valid absolute URL.',
        'configuration',
      )
    }

    if (base.protocol !== 'http:' && base.protocol !== 'https:') {
      throw new ApiError(
        'VITE_API_BASE_URL must use HTTP or HTTPS.',
        'configuration',
      )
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
          'The server returned an invalid response.',
          'invalid-response',
          response.status,
        )
      }
      return undefined
    }
  }

  async function request<T>(
    path: string,
    options: RequestOptions = {},
  ): Promise<T> {
    const authenticated = options.authenticated !== false
    const token = authenticated ? tokenStorage.getToken() : null
    const headers = new Headers({ Accept: 'application/json' })

    if (options.body !== undefined) {
      headers.set('Content-Type', 'application/json')
    }
    if (token) {
      headers.set('Authorization', `Bearer ${token}`)
    }

    const requestUrl = getRequestUrl(path)
    let response: Response
    try {
      response = await fetcher(requestUrl, {
        method: options.method ?? 'GET',
        headers,
        body:
          options.body === undefined
            ? undefined
            : JSON.stringify(options.body),
      })
    } catch {
      throw new ApiError(
        'Could not reach the backend. Check your connection and try again.',
        'network',
      )
    }

    const body = await readResponseBody(response)
    if (!response.ok) {
      if (response.status === 401 && token) {
        try {
          tokenStorage.clear()
        } finally {
          unauthorizedHandler?.()
        }
      }

      throw new ApiError(
        getErrorMessage(body, response.status),
        'http',
        response.status,
      )
    }

    return body as T
  }

  return {
    hasSession() {
      return Boolean(tokenStorage.getToken())
    },

    onUnauthorized(handler: (() => void) | null) {
      unauthorizedHandler = handler
      return () => {
        if (unauthorizedHandler === handler) unauthorizedHandler = null
      }
    },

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
        throw new ApiError(
          'The server returned an invalid login response.',
          'invalid-response',
        )
      }

      tokenStorage.setToken(response.accessToken)
      return response
    },

    async me(): Promise<AuthenticatedUser> {
      const user = await request<unknown>('auth/me')
      if (!isAuthenticatedUser(user)) {
        throw new ApiError(
          'The server returned an invalid user profile.',
          'invalid-response',
        )
      }
      return user
    },

    async getDashboardSummary(): Promise<DashboardSummary> {
      const summary = await request<unknown>('dashboard/summary')
      if (!isDashboardSummary(summary)) {
        throw new ApiError(
          'The server returned an invalid dashboard summary.',
          'invalid-response',
        )
      }
      return summary
    },

    async listStudents(query: StudentListQuery): Promise<StudentListResponse> {
      const params = new URLSearchParams({
        page: String(query.page),
        pageSize: String(query.pageSize),
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
      })
      if (query.search) params.set('search', query.search)
      if (query.status) params.set('status', query.status)
      if (query.intendedDestination) {
        params.set('intendedDestination', query.intendedDestination)
      }

      const response = await request<unknown>(`students?${params.toString()}`)
      if (!isStudentListResponse(response)) {
        throw new ApiError(
          'The server returned an invalid student list.',
          'invalid-response',
        )
      }
      return response
    },

    async listEmployees(): Promise<EmployeeApiRecord[]> {
      const response = await request<unknown>('employees')
      if (
        !Array.isArray(response) ||
        !response.every(isEmployeeApiRecord)
      ) {
        throw new ApiError(
          'The server returned an invalid employee list.',
          'invalid-response',
        )
      }
      return response
    },

    async createStudent(
      payload: StudentMutationPayload,
    ): Promise<StudentApiRecord> {
      const response = await request<unknown>('students', {
        method: 'POST',
        body: payload,
      })
      if (!isStudentApiRecord(response)) {
        throw new ApiError(
          'The server returned an invalid student record.',
          'invalid-response',
        )
      }
      return response
    },

    async updateStudent(
      studentId: string,
      payload: StudentMutationPayload,
    ): Promise<StudentApiRecord> {
      const response = await request<unknown>(
        `students/${encodeURIComponent(studentId)}`,
        { method: 'PATCH', body: payload },
      )
      if (!isStudentApiRecord(response)) {
        throw new ApiError(
          'The server returned an invalid student record.',
          'invalid-response',
        )
      }
      return response
    },

    async changePassword(
      currentPassword: string,
      newPassword: string,
    ): Promise<{ success: true }> {
      const response = await request<unknown>('auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      })
      if (
        !isRecord(response) ||
        response.success !== true
      ) {
        throw new ApiError(
          'The server returned an invalid password response.',
          'invalid-response',
        )
      }
      return { success: true }
    },

    async logout(): Promise<void> {
      try {
        if (tokenStorage.getToken()) {
          await request<{ success: true }>('auth/logout', { method: 'POST' })
        }
      } finally {
        tokenStorage.clear()
      }
    },

    request,
  }
}

const configuredApiBaseUrl = import.meta.env?.VITE_API_BASE_URL ?? ''

export const apiClient = createApiClient({
  baseUrl: configuredApiBaseUrl,
  tokenStorage: createBrowserSessionStorage(),
})
