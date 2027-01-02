import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  createApiClient,
  type AuthenticatedUser,
  type SessionTokenStorage,
} from '../src/api/apiClient.ts'
import { getSettingsAccess } from '../src/auth/navigation.ts'

function makeAccount(
  roleKey: 'employee' | 'manager' | 'admin',
  permissions: string[],
): AuthenticatedUser {
  return {
    id: `user-${roleKey}`,
    organizationId: 'org-1',
    email: `${roleKey}@pakeurolinks.test`,
    firstName: 'Test',
    lastName: roleKey,
    phone: null,
    roles: [{ id: `role-${roleKey}`, key: roleKey, name: roleKey }],
    permissions,
  }
}

function makeFakeJwt(payload: { exp: number; jti: string }): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${header}.${body}.signature`
}

function createMemoryTokenStorage(initialToken: string | null) {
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

test('getSettingsAccess grants Management Lists and Custom Fields to Employees, blocks Organization & Delete, preserves Manager and Admin', () => {
  const employee = makeAccount('employee', [
    'students.view',
    'applications.view',
    'tasks.view',
    'settings.options.manage',
    'settings.fields.manage',
    // Even if a misconfigured row contains settings.org.manage, employee-only UI blocks it.
    'settings.org.manage',
  ])
  assert.deepEqual(getSettingsAccess(employee), {
    isAdmin: false,
    isEmployeeOnly: true,
    canOrg: false,
    canOptions: true,
    canFields: true,
    canDeleteSharedConfig: false,
    canTrash: true,
  })

  const manager = makeAccount('manager', [
    'employees.view',
    'employees.view.team',
    'roles.view',
    'leads.view',
    'students.view',
  ])
  assert.deepEqual(getSettingsAccess(manager), {
    isAdmin: false,
    isEmployeeOnly: false,
    canOrg: false,
    canOptions: false,
    canFields: false,
    canDeleteSharedConfig: false,
    canTrash: true,
  })

  const admin = makeAccount('admin', [
    'settings.org.manage',
    'settings.options.manage',
    'settings.fields.manage',
  ])
  assert.deepEqual(getSettingsAccess(admin), {
    isAdmin: true,
    isEmployeeOnly: false,
    canOrg: true,
    canOptions: true,
    canFields: true,
    canDeleteSharedConfig: true,
    canTrash: true,
  })
})

test('SettingsManagement restricts Delete buttons to Administrators and uses getSettingsAccess', async () => {
  const source = await readFile(
    new URL('../src/features/settings/SettingsManagement.tsx', import.meta.url),
    'utf8',
  )
  assert.ok(source.includes('getSettingsAccess(user)'))
  assert.ok(source.includes('canDeleteSharedConfig && !opt.isBuiltIn'))
  assert.ok(source.includes('{canDeleteSharedConfig && ('))
  assert.ok(source.includes('{canDeleteSharedConfig && pendingDeleteField && ('))
})

test('createApplication seamlessly refreshes expired JWT proactively and sends exact JSON payload once', async () => {
  const nowMs = 1_700_000_000_000
  const expiringToken = makeFakeJwt({ exp: Math.floor((nowMs + 30_000) / 1000), jti: 'sess-app-1' })
  const freshToken = makeFakeJwt({ exp: Math.floor((nowMs + 900_000) / 1000), jti: 'sess-app-1' })
  const { storage, getToken } = createMemoryTokenStorage(expiringToken)
  const employee = makeAccount('employee', ['applications.view', 'applications.manage'])

  const calls: { url: string; method: string; auth: string | null; body: string }[] = []
  const payload = {
    studentId: 'student-1',
    country: 'United Kingdom',
    university: 'University of Leeds',
    program: 'MSc Data Science',
    intake: 'September 2027',
    status: 'Submitted',
    visaStatus: 'NOT_STARTED',
  }

  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    now: () => nowMs,
    fetcher: async (input, init) => {
      const url = String(input)
      calls.push({
        url,
        method: init?.method ?? 'GET',
        auth: new Headers(init?.headers).get('Authorization'),
        body: typeof init?.body === 'string' ? init.body : '',
      })
      if (url.endsWith('/auth/refresh')) {
        return jsonResponse({ accessToken: freshToken, tokenType: 'Bearer', expiresIn: 900, user: employee })
      }
      return jsonResponse({ id: 'app-new', ...payload }, 201)
    },
  })

  const created = await client.createApplication(payload)
  assert.equal((created as unknown as { id: string }).id, 'app-new')
  assert.equal(getToken(), freshToken)
  assert.equal(calls.length, 2)
  assert.equal(calls[0].url, 'https://api.example.test/api/v1/auth/refresh')
  assert.equal(calls[1].url, 'https://api.example.test/api/v1/applications')
  assert.equal(calls[1].auth, `Bearer ${freshToken}`)
  assert.deepEqual(JSON.parse(calls[1].body), payload)
})

test('createApplication recovers from 401 TOKEN_EXPIRED even if storage swapped to another expired token, and captures sessionKey on hard 401', async () => {
  const nowMs = 1_700_000_000_000
  const expiredTokenA = makeFakeJwt({ exp: Math.floor((nowMs - 60_000) / 1000), jti: 'sess-stale' })
  const expiredTokenB = makeFakeJwt({ exp: Math.floor((nowMs - 10_000) / 1000), jti: 'sess-stale' })
  const freshToken = makeFakeJwt({ exp: Math.floor((nowMs + 900_000) / 1000), jti: 'sess-stale' })
  const { storage, getToken } = createMemoryTokenStorage(expiredTokenA)
  const employee = makeAccount('employee', ['applications.view', 'applications.manage'])
  let refreshCalls = 0
  let postCalls = 0

  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    now: () => nowMs,
    fetcher: async (input, init) => {
      const url = String(input)
      const auth = new Headers(init?.headers).get('Authorization')
      if (url.endsWith('/auth/refresh')) {
        refreshCalls += 1
        return jsonResponse({ accessToken: freshToken, tokenType: 'Bearer', expiresIn: 900, user: employee })
      }
      postCalls += 1
      if (auth === `Bearer ${expiredTokenA}`) {
        // Simulate another tab writing another already-expired token while POST was in flight.
        storage.setToken(expiredTokenB)
        return jsonResponse(
          { statusCode: 401, errorCode: 'TOKEN_EXPIRED', message: 'Your access token expired.' },
          401,
        )
      }
      assert.equal(auth, `Bearer ${freshToken}`)
      return jsonResponse({ id: 'app-recovered' }, 201)
    },
  })
  client.setProactiveRefreshPaused(true)

  const created = await client.createApplication({ university: 'Manchester' })
  assert.equal((created as unknown as { id: string }).id, 'app-recovered')
  assert.equal(refreshCalls, 1)
  assert.equal(postCalls, 2)
  assert.equal(getToken(), freshToken)

  // Verify hard 401 captures sessionKey before clearing tokenStorage.
  let capturedSessionKey: string | null | undefined
  client.onUnauthorized((event) => {
    capturedSessionKey = event.sessionKey
    assert.equal(getToken(), null)
  })
  const invalidClient = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryTokenStorage(freshToken).storage,
    now: () => nowMs,
    fetcher: async () =>
      jsonResponse({ statusCode: 401, errorCode: 'SESSION_REVOKED', message: 'Revoked' }, 401),
  })
  invalidClient.onUnauthorized((event) => {
    capturedSessionKey = event.sessionKey
  })
  await assert.rejects(() => invalidClient.me())
  assert.equal(capturedSessionKey, 'sess-stale')
})
