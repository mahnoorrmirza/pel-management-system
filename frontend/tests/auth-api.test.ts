import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ApiError,
  createApiClient,
  type AuthenticatedUser,
  type SessionTokenStorage,
} from '../src/api/apiClient.ts'
import {
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
} from '../src/auth/permissions.ts'

const user: AuthenticatedUser = {
  id: 'user-id',
  organizationId: 'organization-id',
  email: 'employee@example.test',
  firstName: 'Example',
  lastName: 'Employee',
  phone: null,
  roles: [{ id: 'role-id', key: 'manager', name: 'Manager' }],
  permissions: ['students.view', 'students.manage'],
}

function createMemoryStorage(initialToken: string | null = null) {
  let token = initialToken
  const storage: SessionTokenStorage = {
    getToken: () => token,
    setToken: (value) => {
      token = value
    },
    clear: () => {
      token = null
    },
  }
  return { storage, getToken: () => token }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

test('login sends the existing payload and persists only the returned access token', async () => {
  const { storage, getToken } = createMemoryStorage()
  let requestUrl = ''
  let requestInit: RequestInit | undefined
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1/',
    tokenStorage: storage,
    fetcher: async (input, init) => {
      requestUrl = String(input)
      requestInit = init
      return jsonResponse({
        accessToken: 'test-access-token',
        tokenType: 'Bearer',
        expiresIn: 900,
        user,
      })
    },
  })

  const response = await client.login({
    organizationSlug: ' PAK-EURO-LINKS ',
    email: ' EMPLOYEE@EXAMPLE.TEST ',
    password: 'not-logged',
  })

  assert.equal(requestUrl, 'https://api.example.test/api/v1/auth/login')
  assert.deepEqual(JSON.parse(String(requestInit?.body)), {
    organizationSlug: 'pak-euro-links',
    email: 'employee@example.test',
    password: 'not-logged',
  })
  assert.equal(new Headers(requestInit?.headers).has('Authorization'), false)
  assert.equal(getToken(), 'test-access-token')
  assert.equal(response.user.email, user.email)
})

test('me sends the bearer token and returns the authenticated user', async () => {
  const { storage } = createMemoryStorage('session-token')
  let authorization = ''
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    fetcher: async (_input, init) => {
      authorization = new Headers(init?.headers).get('Authorization') ?? ''
      return jsonResponse(user)
    },
  })

  assert.deepEqual(await client.me(), user)
  assert.equal(authorization, 'Bearer session-token')
})

test('dashboard summary uses the authenticated endpoint and validates the response', async () => {
  const { storage } = createMemoryStorage('session-token')
  let requestUrl = ''
  let authorization = ''
  const summary = {
    metrics: {
      totalStudents: { status: 'available', value: 7 },
      activeApplications: { status: 'available', value: 3 },
      newEnquiries: { status: 'available', value: 2 },
      visaApproved: { status: 'available', value: 1 },
    },
    applicationOverview: {
      status: 'available',
      total: 3,
      breakdown: [{ status: 'Submitted', count: 3 }],
    },
    upcomingDeadlines: { status: 'available', items: [] },
    tasksDue: { status: 'available', overdueCount: 0, todayCount: 0, items: [] },
    recentActivity: { status: 'available', activities: [] },
  }
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    fetcher: async (input, init) => {
      requestUrl = String(input)
      authorization = new Headers(init?.headers).get('Authorization') ?? ''
      return jsonResponse(summary)
    },
  })

  assert.deepEqual(await client.getDashboardSummary(), summary)
  assert.equal(requestUrl, 'https://api.example.test/api/v1/dashboard/summary')
  assert.equal(authorization, 'Bearer session-token')
})

test('dashboard summary rejects malformed backend data', async () => {
  const { storage } = createMemoryStorage('session-token')
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    fetcher: async () => jsonResponse({ metrics: {} }),
  })

  await assert.rejects(client.getDashboardSummary(), (error: unknown) => {
    assert.ok(error instanceof ApiError)
    assert.equal(error.kind, 'invalid-response')
    return true
  })
})

test('an authenticated 401 clears the session and notifies the auth provider', async () => {
  const { storage, getToken } = createMemoryStorage('expired-token')
  let unauthorizedCalls = 0
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    fetcher: async () => jsonResponse({ message: 'Unauthorized' }, 401),
  })
  client.onUnauthorized(() => {
    unauthorizedCalls += 1
  })

  await assert.rejects(client.me(), (error: unknown) => {
    assert.ok(error instanceof ApiError)
    assert.equal(error.status, 401)
    return true
  })
  assert.equal(getToken(), null)
  assert.equal(unauthorizedCalls, 1)
})

test('a 403 reports forbidden without clearing the authenticated session', async () => {
  const { storage, getToken } = createMemoryStorage('valid-token')
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    fetcher: async () =>
      jsonResponse({ message: 'Insufficient permissions' }, 403),
  })

  await assert.rejects(client.me(), (error: unknown) => {
    assert.ok(error instanceof ApiError)
    assert.equal(error.status, 403)
    return true
  })
  assert.equal(getToken(), 'valid-token')
})

test('logout sends the bearer token and clears the local session on success', async () => {
  const { storage, getToken } = createMemoryStorage('valid-token')
  let authorization = ''
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    fetcher: async (_input, init) => {
      authorization = new Headers(init?.headers).get('Authorization') ?? ''
      return jsonResponse({ success: true })
    },
  })

  await client.logout()
  assert.equal(authorization, 'Bearer valid-token')
  assert.equal(getToken(), null)
})

test('network failures are surfaced and logout clears the local session', async () => {
  const { storage, getToken } = createMemoryStorage('valid-token')
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    fetcher: async () => {
      throw new TypeError('network unavailable')
    },
  })

  await assert.rejects(client.logout(), (error: unknown) => {
    assert.ok(error instanceof ApiError)
    assert.equal(error.kind, 'network')
    return true
  })
  assert.equal(getToken(), null)
})

test('permission helpers handle missing users and any/all checks', () => {
  assert.equal(hasPermission(user, 'students.view'), true)
  assert.equal(hasPermission(null, 'students.view'), false)
  assert.equal(hasAnyPermission(user, ['employees.manage', 'students.view']), true)
  assert.equal(hasAnyPermission(user, ['employees.manage']), false)
  assert.equal(
    hasAllPermissions(user, ['students.view', 'students.manage']),
    true,
  )
  assert.equal(
    hasAllPermissions(user, ['students.view', 'employees.manage']),
    false,
  )
})

test('an unconfigured API URL fails explicitly without making a request', async () => {
  const { storage } = createMemoryStorage()
  let fetchCalls = 0
  const client = createApiClient({
    baseUrl: '',
    tokenStorage: storage,
    fetcher: async () => {
      fetchCalls += 1
      return jsonResponse({})
    },
  })

  await assert.rejects(client.me(), (error: unknown) => {
    assert.ok(error instanceof ApiError)
    assert.equal(error.kind, 'configuration')
    return true
  })
  assert.equal(fetchCalls, 0)
})
