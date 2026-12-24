import assert from 'node:assert/strict'
import test from 'node:test'
import { createApiClient, type SessionTokenStorage } from '../src/api/apiClient.ts'

function createMemoryStorage(initialToken: string | null = 'test-token'): SessionTokenStorage {
  let token = initialToken
  return {
    getToken: () => token,
    setToken: (value) => {
      token = value
    },
    clear: () => {
      token = null
    },
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

test('workspace endpoints send bearer token and expected paths', async () => {
  const calls: { url: string; method: string; auth: string | null }[] = []
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage('tok-123'),
    fetcher: async (input, init) => {
      const headers = new Headers(init?.headers)
      calls.push({
        url: String(input),
        method: init?.method ?? 'GET',
        auth: headers.get('Authorization'),
      })
      if (String(input).includes('/notifications')) {
        return jsonResponse({ data: [], unreadCount: 0, meta: { page: 1, pageSize: 20, total: 0, totalPages: 1 } })
      }
      if (String(input).includes('/favorites/toggle')) {
        return jsonResponse({ favorited: true })
      }
      if (String(input).includes('/saved-filters')) {
        return jsonResponse({ id: 'f-1', module: 'students', name: 'UK', filters: {}, createdAt: '', updatedAt: '' })
      }
      if (String(input).includes('/archive/student/s-1/restore')) {
        return jsonResponse({ id: 's-1', archivedAt: null })
      }
      if (String(input).includes('/archive/student/s-1')) {
        return jsonResponse({ id: 's-1', archivedAt: '2026-12-24T00:00:00.000Z' })
      }
      return jsonResponse({ success: true })
    },
  })

  await client.listNotifications({ page: 1, pageSize: 20 })
  await client.toggleFavorite({ entityType: 'Student', entityId: 's-1', label: 'Aisha' })
  await client.createSavedFilter({ module: 'students', name: 'UK', filters: { destination: 'UK' } })
  await client.archiveRecord('student', 's-1')
  await client.restoreRecord('student', 's-1')

  assert.equal(calls.every((c) => c.auth === 'Bearer tok-123'), true)
  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url}`),
    [
      'GET https://api.example.test/api/v1/notifications?page=1&pageSize=20',
      'POST https://api.example.test/api/v1/workspace/favorites/toggle',
      'POST https://api.example.test/api/v1/workspace/saved-filters',
      'POST https://api.example.test/api/v1/archive/student/s-1',
      'POST https://api.example.test/api/v1/archive/student/s-1/restore',
    ],
  )
})

test('downloadExport returns blob and filename from Content-Disposition', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage('tok-exp'),
    fetcher: async () =>
      new Response('col1,col2\na,b', {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="pel-reports-2026-12-24.csv"',
        },
      }),
  })

  const { blob, filename } = await client.downloadExport('reports', 'csv', '2026-12-01', '2026-12-24')
  assert.equal(filename, 'pel-reports-2026-12-24.csv')
  assert.equal(await blob.text(), 'col1,col2\na,b')
})

test('resetPassword posts token and newPassword without requiring session token', async () => {
  let capturedAuth: string | null = 'unset'
  let capturedBody: unknown
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(null),
    fetcher: async (_input, init) => {
      const headers = new Headers(init?.headers)
      capturedAuth = headers.get('Authorization')
      capturedBody = JSON.parse(String(init?.body ?? '{}'))
      return jsonResponse({ success: true })
    },
  })

  const res = await client.resetPassword('r'.repeat(40), 'NewStrongPassword123!')
  assert.deepEqual(res, { success: true })
  assert.equal(capturedAuth, null)
  assert.deepEqual(capturedBody, { token: 'r'.repeat(40), newPassword: 'NewStrongPassword123!' })
})
