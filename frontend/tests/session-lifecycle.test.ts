import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ApiError,
  createApiClient,
  type AuthenticatedUser,
  type SessionTokenStorage,
} from '../src/api/apiClient.ts'
import {
  ABSOLUTE_SESSION_LIMIT_MS,
  broadcastSessionLogoutSignal,
  computeSessionStatus,
  evaluateTabSessionWithSharedActivity,
  getUnauthorizedMessage,
  INACTIVITY_TIMEOUT_MS,
  INACTIVITY_WARNING_DURATION_MS,
  parseSharedLogoutSignal,
  readSharedSessionActivity,
  SESSION_WARNING_CONTINUE_LABEL,
  SESSION_WARNING_HEADING,
  SESSION_WARNING_LOGOUT_LABEL,
  SHARED_ACTIVITY_KEY,
  SHARED_LOGOUT_KEY,
  TOTAL_INACTIVITY_LIMIT_MS,
  writeSharedSessionActivity,
  type BroadcastChannelLike,
  type StorageLike,
} from '../src/auth/sessionPolicy.ts'

const user: AuthenticatedUser = {
  id: 'user-1',
  organizationId: 'org-1',
  email: 'amina@pakeurolinks.test',
  firstName: 'Amina',
  lastName: 'Khan',
  phone: null,
  roles: [{ id: 'role-1', key: 'manager', name: 'Manager' }],
  permissions: ['students.view', 'students.manage', 'documents.view', 'documents.upload'],
}

const sampleStudent = {
  id: '36a387f4-bdb9-4bf1-9ed1-c6e65cb91be4',
  reference: 'PEL-2026-0012',
  fullName: 'Example Student',
  email: 'student@example.test',
  phone: '+92 300 0000000',
  dateOfBirth: '2002-04-18T00:00:00.000Z',
  city: 'Lahore',
  educationLevel: 'Bachelor',
  previousQualification: 'BBA',
  academicScore: '3.5 CGPA',
  intendedDestination: 'United Kingdom',
  intendedDegree: 'Master',
  preferredSubject: 'Business',
  assignedEmployeeId: null,
  assignedEmployee: null,
  status: 'New enquiry',
  notes: 'Updated after 14m',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  academicHistory: [],
}

function makeFakeJwt(payload: { exp: number; jti: string }): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${header}.${body}.signature`
}

function createMemoryTokenStorage(initialToken: string | null = null) {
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

function createMemoryKvStorage(): StorageLike & { snapshot: () => Record<string, string> } {
  const data = new Map<string, string>()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: (key) => {
      data.delete(key)
    },
    snapshot: () => Object.fromEntries(data.entries()),
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

test('session policy constants and exact warning modal copy match required specification', () => {
  assert.equal(INACTIVITY_TIMEOUT_MS, 30 * 60 * 1000)
  assert.equal(INACTIVITY_WARNING_DURATION_MS, 5 * 60 * 1000)
  assert.equal(TOTAL_INACTIVITY_LIMIT_MS, 35 * 60 * 1000)
  assert.equal(ABSOLUTE_SESSION_LIMIT_MS, 12 * 60 * 60 * 1000)
  assert.equal(SESSION_WARNING_HEADING, 'Still there?')
  assert.equal(SESSION_WARNING_CONTINUE_LABEL, 'Yes, continue working')
  assert.equal(SESSION_WARNING_LOGOUT_LABEL, 'No, log me out')
})

test('computeSessionStatus enforces 30m idle warning, 5m countdown, 35m logout, and 12h absolute limit', () => {
  const start = 1_000_000
  assert.deepEqual(
    computeSessionStatus(start, start, start + 29 * 60 * 1000 + 59_000),
    { state: 'active', warningSecondsLeft: null },
  )
  assert.deepEqual(
    computeSessionStatus(start, start, start + 30 * 60 * 1000),
    { state: 'warning', warningSecondsLeft: 300 },
  )
  assert.deepEqual(
    computeSessionStatus(start, start, start + 34 * 60 * 1000 + 59_000),
    { state: 'warning', warningSecondsLeft: 1 },
  )
  assert.deepEqual(
    computeSessionStatus(start, start, start + 35 * 60 * 1000),
    { state: 'expired', reason: 'inactivity', warningSecondsLeft: null },
  )
  // Even with activity 1 second ago, 12-hour absolute limit expires the session.
  const twelveHours = start + ABSOLUTE_SESSION_LIMIT_MS
  assert.deepEqual(
    computeSessionStatus(start, twelveHours - 1000, twelveHours),
    { state: 'expired', reason: 'absolute', warningSecondsLeft: null },
  )
})

test('active employee seamlessly renews JWT proactively before expiry without logout', async () => {
  let currentNowMs = 1_700_000_000_000
  const initialToken = makeFakeJwt({
    exp: Math.floor((currentNowMs + 15 * 60 * 1000) / 1000),
    jti: 'session-abc',
  })
  const renewedToken = makeFakeJwt({
    exp: Math.floor((currentNowMs + 30 * 60 * 1000) / 1000),
    jti: 'session-abc',
  })
  const { storage, getToken } = createMemoryTokenStorage(initialToken)
  const calls: string[] = []
  let unauthorizedCount = 0
  let activityCount = 0

  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    now: () => currentNowMs,
    fetcher: async (input, init) => {
      const url = String(input)
      calls.push(`${init?.method ?? 'GET'} ${url}`)
      if (url.endsWith('/auth/refresh')) {
        assert.equal(new Headers(init?.headers).get('Authorization'), `Bearer ${initialToken}`)
        return jsonResponse({
          accessToken: renewedToken,
          tokenType: 'Bearer',
          expiresIn: 900,
          user,
        })
      }
      assert.equal(new Headers(init?.headers).get('Authorization'), `Bearer ${renewedToken}`)
      return jsonResponse(sampleStudent)
    },
  })
  client.onUnauthorized(() => {
    unauthorizedCount += 1
  })
  client.onActivity(() => {
    activityCount += 1
  })

  // Advance to 14 minutes after issue (within 2-minute proactive refresh buffer).
  currentNowMs += 14 * 60 * 1000
  const student = await client.updateStudent(sampleStudent.id, { notes: 'Updated after 14m' })

  assert.equal(student.id, sampleStudent.id)
  assert.equal(getToken(), renewedToken)
  assert.equal(unauthorizedCount, 0)
  assert.equal(activityCount, 1)
  assert.deepEqual(calls, [
    'POST https://api.example.test/api/v1/auth/refresh',
    `PATCH https://api.example.test/api/v1/students/${sampleStudent.id}`,
  ])
})

test('concurrent requests hitting 401 TOKEN_EXPIRED perform exactly one single-flight refresh and all succeed', async () => {
  const expiredToken = makeFakeJwt({ exp: 1000, jti: 'session-shared' })
  const freshToken = makeFakeJwt({ exp: 9_999_999_999, jti: 'session-shared' })
  const { storage, getToken } = createMemoryTokenStorage(expiredToken)
  let refreshCount = 0
  let unauthorizedCount = 0

  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    now: () => 5_000_000,
    fetcher: async (input, init) => {
      const url = String(input)
      const auth = new Headers(init?.headers).get('Authorization')
      if (url.endsWith('/auth/refresh')) {
        refreshCount += 1
        await new Promise((resolve) => setTimeout(resolve, 25))
        return jsonResponse({
          accessToken: freshToken,
          tokenType: 'Bearer',
          expiresIn: 900,
          user,
        })
      }
      if (auth === `Bearer ${expiredToken}`) {
        return jsonResponse(
          { statusCode: 401, errorCode: 'TOKEN_EXPIRED', message: 'Your access token expired.' },
          401,
        )
      }
      if (url.includes('/students/')) {
        return jsonResponse(sampleStudent)
      }
      return jsonResponse({ ok: true, url })
    },
  })
  client.onUnauthorized(() => {
    unauthorizedCount += 1
  })
  // Pause proactive refresh so all 4 hit reactive 401 TOKEN_EXPIRED simultaneously.
  client.setProactiveRefreshPaused(true)

  const results = await Promise.all([
    client.updateStudent(sampleStudent.id, { notes: 'a' }),
    client.updateLead('lead-1', { notes: 'b' }),
    client.updateApplication('app-1', { notes: 'c' }),
    client.updateTask('task-1', { title: 'd' }),
  ])

  assert.equal(results.length, 4)
  assert.equal(refreshCount, 1)
  assert.equal(unauthorizedCount, 0)
  assert.equal(getToken(), freshToken)
})

test('browser refresh restores session via me() even if stored JWT expired while AuthSession stayed valid', async () => {
  const expiredToken = makeFakeJwt({ exp: 1000, jti: 'session-refresh' })
  const freshToken = makeFakeJwt({ exp: 9_999_999_999, jti: 'session-refresh' })
  const { storage, getToken } = createMemoryTokenStorage(expiredToken)
  let unauthorizedCount = 0

  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    now: () => 1_700_000_000_000,
    fetcher: async (input) => {
      if (String(input).endsWith('/auth/refresh')) {
        return jsonResponse({
          accessToken: freshToken,
          tokenType: 'Bearer',
          expiresIn: 900,
          user,
        })
      }
      return jsonResponse(user)
    },
  })
  client.onUnauthorized(() => {
    unauthorizedCount += 1
  })

  const restored = await client.me()
  assert.equal(restored.email, user.email)
  assert.equal(getToken(), freshToken)
  assert.equal(unauthorizedCount, 0)
})

test('keepAlive calls /auth/keepalive and updates stored token and expiry hint', async () => {
  const initialToken = makeFakeJwt({ exp: 1_700_000_100, jti: 'session-keep' })
  const nextToken = makeFakeJwt({ exp: 1_700_001_000, jti: 'session-keep' })
  const { storage, getToken } = createMemoryTokenStorage(initialToken)
  let refreshedNotified = false
  let calledUrl = ''

  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    now: () => 1_700_000_000_000,
    fetcher: async (input) => {
      calledUrl = String(input)
      return jsonResponse({
        accessToken: nextToken,
        tokenType: 'Bearer',
        expiresIn: 900,
        user,
      })
    },
  })
  client.onSessionRefreshed(() => {
    refreshedNotified = true
  })

  await client.keepAlive()
  assert.equal(calledUrl, 'https://api.example.test/api/v1/auth/keepalive')
  assert.equal(getToken(), nextToken)
  assert.equal(refreshedNotified, true)
})

test('ordinary 400, 403, 404, 409, 500, and 503 errors preserve authentication state across CRUD and blob calls', async () => {
  const validToken = makeFakeJwt({ exp: 9_999_999_999, jti: 'session-stable' })
  const statuses = [400, 403, 404, 409, 500, 503]

  for (const status of statuses) {
    const { storage, getToken } = createMemoryTokenStorage(validToken)
    let unauthorizedCount = 0
    const client = createApiClient({
      baseUrl: 'https://api.example.test/api/v1',
      tokenStorage: storage,
      now: () => 1_000_000,
      fetcher: async () => jsonResponse({ message: `Failure ${status}` }, status),
    })
    client.onUnauthorized(() => {
      unauthorizedCount += 1
    })

    await assert.rejects(client.updateStudent('s1', { notes: 'x' }), (e: unknown) => {
      assert.ok(e instanceof ApiError)
      assert.equal(e.status, status)
      return true
    })
    await assert.rejects(client.previewDocument('doc-1'), (e: unknown) => {
      assert.ok(e instanceof ApiError)
      assert.equal(e.status, status)
      return true
    })
    await assert.rejects(client.downloadDocument('doc-1'), (e: unknown) => {
      assert.ok(e instanceof ApiError)
      assert.equal(e.status, status)
      return true
    })
    await assert.rejects(client.downloadExport('students', 'csv'), (e: unknown) => {
      assert.ok(e instanceof ApiError)
      assert.equal(e.status, status)
      return true
    })

    assert.equal(getToken(), validToken, `status ${status} must keep token`)
    assert.equal(unauthorizedCount, 0, `status ${status} must not trigger logout`)
  }
})

test('transient 503 or network failure during refreshSession does not clear token or force logout', async () => {
  const validToken = makeFakeJwt({ exp: 9_999_999_999, jti: 'session-net' })
  const { storage, getToken } = createMemoryTokenStorage(validToken)
  let unauthorizedCount = 0

  const client503 = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    fetcher: async () => jsonResponse({ message: 'Database busy' }, 503),
  })
  client503.onUnauthorized(() => {
    unauthorizedCount += 1
  })
  await assert.rejects(client503.refreshSession(), (e: unknown) => e instanceof ApiError && e.status === 503)
  assert.equal(getToken(), validToken)
  assert.equal(unauthorizedCount, 0)

  const clientNetwork = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    fetcher: async () => {
      throw new TypeError('offline')
    },
  })
  clientNetwork.onUnauthorized(() => {
    unauthorizedCount += 1
  })
  await assert.rejects(clientNetwork.keepAlive(), (e: unknown) => e instanceof ApiError && e.kind === 'network')
  assert.equal(getToken(), validToken)
  assert.equal(unauthorizedCount, 0)
})

test('genuine revocation/expiry 401 codes trigger logout consistently across request, preview, download, and export', async () => {
  const validToken = makeFakeJwt({ exp: 9_999_999_999, jti: 'session-revoked' })
  const codes = ['SESSION_REVOKED', 'SESSION_IDLE_EXPIRED', 'SESSION_ABSOLUTE_LIMIT', 'INVALID_TOKEN']

  for (const errorCode of codes) {
    const actions = [
      (c: ReturnType<typeof createApiClient>) => c.me(),
      (c: ReturnType<typeof createApiClient>) => c.previewDocument('doc-1'),
      (c: ReturnType<typeof createApiClient>) => c.downloadDocument('doc-1'),
      (c: ReturnType<typeof createApiClient>) => c.downloadExport('students', 'xlsx'),
    ]

    for (const run of actions) {
      const { storage, getToken } = createMemoryTokenStorage(validToken)
      let receivedCode: string | undefined
      const client = createApiClient({
        baseUrl: 'https://api.example.test/api/v1',
        tokenStorage: storage,
        now: () => 1_000_000,
        fetcher: async () => jsonResponse({ statusCode: 401, errorCode, message: 'Ended' }, 401),
      })
      client.onUnauthorized((event) => {
        receivedCode = event.errorCode
      })

      await assert.rejects(run(client), (e: unknown) => {
        assert.ok(e instanceof ApiError)
        assert.equal(e.status, 401)
        assert.equal(e.errorCode, errorCode)
        return true
      })
      assert.equal(getToken(), null)
      assert.equal(receivedCode, errorCode)
    }
  }
})

test('duplicated tab activity sync prevents idle Tab A from logging out active Tab B and keeps zero tokens in shared storage', () => {
  const sharedStorage = createMemoryKvStorage()
  const postedMessages: unknown[] = []
  const channel: BroadcastChannelLike = {
    postMessage: (msg) => postedMessages.push(msg),
  }
  const sessionKey = 'opaque-session-uuid'
  const start = 1_000_000

  // Tab A started at t = 0 and goes idle for 36 minutes.
  writeSharedSessionActivity(
    { sessionKey, sessionStartedAt: start, lastActivityAt: start },
    sharedStorage,
    channel,
  )

  // Tab B (duplicate tab sharing same sessionKey) is active at t = 34 minutes.
  writeSharedSessionActivity(
    { sessionKey, sessionStartedAt: start + 5 * 60 * 1000, lastActivityAt: start + 34 * 60 * 1000 },
    sharedStorage,
    channel,
  )

  // Shared storage keeps earliest sessionStartedAt (cannot extend 12h limit) and latest lastActivityAt.
  const merged = readSharedSessionActivity(sessionKey, sharedStorage)
  assert.deepEqual(merged, {
    sessionKey,
    sessionStartedAt: start,
    lastActivityAt: start + 34 * 60 * 1000,
  })

  // Ensure no token/PII keys exist in shared storage.
  assert.deepEqual(Object.keys(sharedStorage.snapshot()), [SHARED_ACTIVITY_KEY])

  // At t = 36 minutes, idle Tab A checks shared activity and stays ACTIVE instead of logging out Tab B.
  const evaluated = evaluateTabSessionWithSharedActivity({
    sessionKey,
    localStartedAt: start,
    localLastActivityAt: start,
    now: start + 36 * 60 * 1000,
    sharedStorage,
  })
  assert.equal(evaluated.status.state, 'active')
  assert.equal(evaluated.effectiveStartedAt, start)

  // Different sessionKey does NOT cross-contaminate activity timestamps.
  const isolated = evaluateTabSessionWithSharedActivity({
    sessionKey: 'different-session-uuid',
    localStartedAt: start,
    localLastActivityAt: start,
    now: start + 36 * 60 * 1000,
    sharedStorage,
  })
  assert.equal(isolated.status.state, 'expired')

  // Logout signal propagates cleanly and clears shared activity entry.
  broadcastSessionLogoutSignal(
    { sessionKey, reason: 'manual', message: 'You signed out.', at: start + 37 * 60 * 1000 },
    sharedStorage,
    channel,
  )
  assert.equal(readSharedSessionActivity(sessionKey, sharedStorage), null)
  const parsedLogout = parseSharedLogoutSignal(sharedStorage.getItem(SHARED_LOGOUT_KEY))
  assert.equal(parsedLogout?.reason, 'manual')
  assert.equal(postedMessages.length, 3)
})

test('getUnauthorizedMessage maps structured auth error codes to clear employee-facing messages', () => {
  assert.equal(
    getUnauthorizedMessage({ errorCode: 'SESSION_IDLE_EXPIRED' }),
    'You were signed out after 30 minutes of inactivity. Please sign in again.',
  )
  assert.equal(
    getUnauthorizedMessage({ errorCode: 'SESSION_ABSOLUTE_LIMIT' }),
    'Your 12-hour session has ended. Please sign in again.',
  )
  assert.equal(
    getUnauthorizedMessage({ errorCode: 'SESSION_REVOKED' }),
    'Your session was ended. Please sign in again.',
  )
  assert.equal(
    getUnauthorizedMessage({ errorCode: 'TOKEN_EXPIRED' }),
    'Your session expired. Sign in again.',
  )
  assert.equal(
    getUnauthorizedMessage({ errorCode: 'INVALID_TOKEN' }),
    'Your session expired. Sign in again.',
  )
})
