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
      if (String(input).includes('/trash/student/s-1/restore')) {
        return jsonResponse({ id: 's-1', archivedAt: null })
      }
      if (String(input).includes('/trash/student/s-1')) {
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
      'POST https://api.example.test/api/v1/trash/student/s-1',
      'POST https://api.example.test/api/v1/trash/student/s-1/restore',
    ],
  )
})

test('trash endpoints support search filtering, permanent deletion, and confirmed Empty Trash', async () => {
  const calls: { url: string; method: string; body: unknown }[] = []
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage('tok-trash'),
    fetcher: async (input, init) => {
      calls.push({
        url: String(input),
        method: init?.method ?? 'GET',
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      })
      if (String(input).includes('/trash?')) {
        return jsonResponse({
          data: [],
          meta: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
        })
      }
      if (String(input).includes('/permanent')) {
        return jsonResponse({ deleted: true, entityType: 'document', id: 'doc-1' })
      }
      return jsonResponse({
        deletedCount: 2,
        skippedCount: 1,
        deletedByType: { student: 0, lead: 0, application: 0, task: 1, document: 1 },
        skippedByType: { student: 1, lead: 0, application: 0, task: 0, document: 0 },
        fileCleanupWarnings: 0,
      })
    },
  })

  await client.listArchived({ entityType: 'document', search: 'passport', page: 1, pageSize: 20 })
  await client.permanentlyDeleteRecord('document', 'doc-1')
  await client.emptyTrash({ confirm: 'EMPTY_TRASH', entityType: 'document' })

  assert.deepEqual(calls, [
    {
      url: 'https://api.example.test/api/v1/trash?entityType=document&search=passport&page=1&pageSize=20',
      method: 'GET',
      body: undefined,
    },
    {
      url: 'https://api.example.test/api/v1/trash/document/doc-1/permanent',
      method: 'DELETE',
      body: undefined,
    },
    {
      url: 'https://api.example.test/api/v1/trash/empty',
      method: 'POST',
      body: { confirm: 'EMPTY_TRASH', entityType: 'document' },
    },
  ])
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
