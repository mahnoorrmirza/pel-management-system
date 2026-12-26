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

test('updateEmployeeRoles uses PATCH with roleIds body', async () => {
  let capturedMethod = ''
  let capturedUrl = ''
  let capturedBody: unknown
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async (input, init) => {
      capturedUrl = String(input)
      capturedMethod = init?.method ?? 'GET'
      capturedBody = JSON.parse(String(init?.body ?? '{}'))
      return jsonResponse({ id: 'emp-1', roles: [] })
    },
  })

  await client.updateEmployeeRoles('emp-1', ['role-a', 'role-b'])

  assert.equal(capturedMethod, 'PATCH')
  assert.equal(capturedUrl, 'https://api.example.test/api/v1/employees/emp-1/roles')
  assert.deepEqual(capturedBody, { roleIds: ['role-a', 'role-b'] })
})

test('createEmployee posts exact database UUIDv1 role ID in roleIds', async () => {
  const managerRoleUuid = 'd7b3a120-f214-11f0-9a3b-0242ac120002'
  let capturedMethod = ''
  let capturedUrl = ''
  let capturedBody: unknown
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async (input, init) => {
      capturedUrl = String(input)
      capturedMethod = init?.method ?? 'GET'
      capturedBody = JSON.parse(String(init?.body ?? '{}'))
      return jsonResponse({
        id: 'emp-new',
        roles: [{ id: managerRoleUuid, key: 'manager', name: 'Manager' }],
      }, 201)
    },
  })

  const created = await client.createEmployee({
    firstName: 'Amina',
    lastName: 'Tariq',
    email: 'amina@pakeurolinks.com',
    password: 'StrongTempPassword!2026',
    roleIds: [managerRoleUuid],
  })

  assert.equal(capturedMethod, 'POST')
  assert.equal(capturedUrl, 'https://api.example.test/api/v1/employees')
  assert.deepEqual(capturedBody, {
    firstName: 'Amina',
    lastName: 'Tariq',
    email: 'amina@pakeurolinks.com',
    password: 'StrongTempPassword!2026',
    roleIds: [managerRoleUuid],
  })
  assert.deepEqual(created.roles, [{ id: managerRoleUuid, key: 'manager', name: 'Manager' }])
})

test('listRoles preserves string[] permissions matching backend contract', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async () =>
      jsonResponse([
        {
          id: 'role-1',
          organizationId: 'org-1',
          name: 'Manager',
          key: 'manager',
          description: 'Team manager',
          isSystem: true,
          deactivatedAt: null,
          memberCount: 2,
          permissions: ['students.view.team', 'leads.view.team'],
        },
      ]),
  })

  const roles = await client.listRoles()
  assert.deepEqual(roles[0].permissions, ['students.view.team', 'leads.view.team'])
  assert.equal(roles[0].permissions.includes('students.view.team'), true)
})

test('deleteDocument surfaces fileCleanupWarning flag from backend', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async () =>
      jsonResponse({ deleted: true, id: 'doc-1', fileCleanupWarning: true }),
  })

  const res = await client.deleteDocument('doc-1')
  assert.equal(res.deleted, true)
  assert.equal(res.fileCleanupWarning, true)
})

test('getDocument, getTask, and listFollowUps call the expected endpoints', async () => {
  const urls: string[] = []
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async (input) => {
      urls.push(String(input))
      return jsonResponse({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } })
    },
  })

  await client.getDocument('doc-99')
  await client.getTask('task-42')
  await client.listFollowUps({ page: 2, pageSize: 20 })

  assert.deepEqual(urls, [
    'https://api.example.test/api/v1/documents/doc-99',
    'https://api.example.test/api/v1/tasks/task-42',
    'https://api.example.test/api/v1/tasks/follow-ups?page=2&pageSize=20',
  ])
})
