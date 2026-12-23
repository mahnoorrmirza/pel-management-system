import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createApiClient,
  type SessionTokenStorage,
} from '../src/api/apiClient.ts'

const employee = {
  id: '36a387f4-bdb9-4bf1-9ed1-c6e65cb91be4',
  organizationId: '5a941e88-9a02-430a-b257-84af84b5257f',
  email: 'member@example.test',
  firstName: 'Team',
  lastName: 'Member',
  phone: null,
  jobTitle: 'Counsellor',
  department: 'Student counselling',
  joiningDate: null,
  managerId: '143ca303-67a4-4f4f-91e8-47d1e4d8793c',
  mustChangePassword: false,
  status: 'ACTIVE',
  deactivatedAt: null,
  lastLoginAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  roles: [{ id: 'role-id', key: 'employee', name: 'Employee' }],
}

function memoryStorage(): SessionTokenStorage {
  return {
    getToken: () => 'session-token',
    setToken: () => undefined,
    clear: () => undefined,
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

test('role panel loads direct reports through the existing employee endpoint', async () => {
  let requestUrl = ''
  let authorization = ''
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: memoryStorage(),
    fetcher: async (input, init) => {
      requestUrl = String(input)
      authorization = new Headers(init?.headers).get('Authorization') ?? ''
      return jsonResponse([employee])
    },
  })

  const result = await client.listEmployees()

  assert.equal(requestUrl, 'https://api.example.test/api/v1/employees')
  assert.equal(authorization, 'Bearer session-token')
  assert.equal(result[0]?.email, employee.email)
})

test('role panel changes password through the existing auth endpoint', async () => {
  let requestUrl = ''
  let requestMethod = ''
  let requestBody: unknown
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: memoryStorage(),
    fetcher: async (input, init) => {
      requestUrl = String(input)
      requestMethod = init?.method ?? 'GET'
      requestBody = init?.body ? JSON.parse(String(init.body)) : undefined
      return jsonResponse({ success: true })
    },
  })

  const result = await client.changePassword(
    'temporary-password',
    'new-secure-password',
  )

  assert.equal(requestUrl, 'https://api.example.test/api/v1/auth/change-password')
  assert.equal(requestMethod, 'POST')
  assert.deepEqual(requestBody, {
    currentPassword: 'temporary-password',
    newPassword: 'new-secure-password',
  })
  assert.deepEqual(result, { success: true })
})
