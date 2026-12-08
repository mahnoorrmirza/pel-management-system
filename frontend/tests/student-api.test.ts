import assert from 'node:assert/strict'
import test from 'node:test'
import { createApiClient, type SessionTokenStorage } from '../src/api/apiClient.ts'

const record = {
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
  notes: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  academicHistory: [],
}

function createMemoryStorage(token: string | null = 'session-token') {
  const storage: SessionTokenStorage = {
    getToken: () => token,
    setToken: () => undefined,
    clear: () => undefined,
  }
  return storage
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

test('student listing sends authenticated pagination and filter parameters', async () => {
  let requestUrl = ''
  let authorization = ''
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async (input, init) => {
      requestUrl = String(input)
      authorization = new Headers(init?.headers).get('Authorization') ?? ''
      return jsonResponse({
        data: [record],
        pagination: { page: 2, pageSize: 20, total: 21, totalPages: 2 },
      })
    },
  })

  const result = await client.listStudents({
    page: 2,
    pageSize: 20,
    search: 'Example',
    status: 'New enquiry',
    intendedDestination: 'United Kingdom',
    sortBy: 'createdAt',
    sortOrder: 'desc',
  })

  const url = new URL(requestUrl)
  assert.equal(url.pathname, '/api/v1/students')
  assert.equal(url.searchParams.get('page'), '2')
  assert.equal(url.searchParams.get('pageSize'), '20')
  assert.equal(url.searchParams.get('search'), 'Example')
  assert.equal(url.searchParams.get('status'), 'New enquiry')
  assert.equal(url.searchParams.get('intendedDestination'), 'United Kingdom')
  assert.equal(authorization, 'Bearer session-token')
  assert.equal(result.pagination.totalPages, 2)
  assert.equal(result.data[0]?.reference, record.reference)
})

test('student create and update use the backend contracts and UUID route', async () => {
  const calls: { url: string; method: string; body: unknown }[] = []
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async (input, init) => {
      calls.push({
        url: String(input),
        method: init?.method ?? 'GET',
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      })
      return jsonResponse(record)
    },
  })
  const payload = {
    fullName: 'Example Student',
    email: 'student@example.test',
    phone: '+92 300 0000000',
    dateOfBirth: '2002-04-18',
    city: 'Lahore',
    educationLevel: 'Bachelor',
    previousQualification: 'BBA',
    academicScore: '3.5 CGPA',
    intendedDestination: 'United Kingdom',
    intendedDegree: 'Master',
    preferredSubject: 'Business',
  }

  await client.createStudent(payload)
  await client.updateStudent(record.id, { ...payload, status: 'In progress' })

  assert.equal(calls[0]?.url, 'https://api.example.test/api/v1/students')
  assert.equal(calls[0]?.method, 'POST')
  assert.deepEqual(calls[0]?.body, payload)
  assert.equal(
    calls[1]?.url,
    `https://api.example.test/api/v1/students/${record.id}`,
  )
  assert.equal(calls[1]?.method, 'PATCH')
  assert.equal(
    (calls[1]?.body as { status?: string } | undefined)?.status,
    'In progress',
  )
})

test('student listing rejects malformed pagination data', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async () =>
      jsonResponse({ data: [record], pagination: { page: 1 } }),
  })

  await assert.rejects(client.listStudents({
    page: 1,
    pageSize: 20,
    sortBy: 'createdAt',
    sortOrder: 'desc',
  }), { kind: 'invalid-response' })
})
