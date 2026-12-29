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

const sampleStudentRecord = {
  id: 'stu-1',
  reference: 'PEL-MAN-001',
  fullName: 'Ayesha Khan',
  email: 'ayesha@example.test',
  phone: '+923001234567',
  dateOfBirth: '2002-05-14',
  city: 'Lahore',
  educationLevel: 'Bachelor',
  previousQualification: 'BSc Computer Science',
  academicScore: '3.6 GPA',
  intendedDestination: 'United Kingdom',
  intendedDegree: 'Masters',
  preferredSubject: 'Data Science',
  assignedEmployeeId: 'emp-1',
  assignedEmployee: {
    id: 'emp-1',
    firstName: 'Ali',
    lastName: 'Raza',
    email: 'ali@pel.test',
  },
  status: 'New enquiry',
  notes: null,
  createdAt: '2026-12-28T10:00:00.000Z',
  updatedAt: '2026-12-28T10:00:00.000Z',
  academicHistory: [],
}

test('changePassword returning 401 does not clear session token or fire unauthorized handler', async () => {
  const storage = createMemoryStorage('active-jwt-token')
  let unauthorizedCalls = 0
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: storage,
    fetcher: async (input) => {
      if (String(input).endsWith('/auth/change-password')) {
        return jsonResponse({ message: 'Current password is incorrect' }, 401)
      }
      return jsonResponse({ message: 'Unauthorized' }, 401)
    },
  })
  client.onUnauthorized(() => {
    unauthorizedCalls += 1
  })

  await assert.rejects(
    () => client.changePassword('wrong-password', 'NewStrongPass!2026'),
    /Current password is incorrect/,
  )
  assert.equal(storage.getToken(), 'active-jwt-token')
  assert.equal(unauthorizedCalls, 0)

  // Normal authenticated endpoints still clear session and fire unauthorized handler on 401.
  await assert.rejects(() => client.listRoles(), /Unauthorized/)
  assert.equal(storage.getToken(), null)
  assert.equal(unauthorizedCalls, 1)
})

test('createStudent forwards optional manual reference and omits it when absent', async () => {
  const bodies: Record<string, unknown>[] = []
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async (_input, init) => {
      bodies.push(JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>)
      return jsonResponse(sampleStudentRecord, 201)
    },
  })

  const basePayload = {
    fullName: 'Ayesha Khan',
    email: 'ayesha@example.test',
    phone: '+923001234567',
    dateOfBirth: '2002-05-14',
    city: 'Lahore',
    educationLevel: 'Bachelor',
    previousQualification: 'BSc Computer Science',
    academicScore: '3.6 GPA',
    intendedDestination: 'United Kingdom',
    intendedDegree: 'Masters',
    preferredSubject: 'Data Science',
    assignedEmployeeId: 'emp-1',
    notes: '',
    academicHistory: [],
  }

  await client.createStudent({ ...basePayload, reference: 'PEL-MAN-001' })
  await client.createStudent(basePayload)

  assert.equal(bodies[0].reference, 'PEL-MAN-001')
  assert.equal('reference' in bodies[1], false)
})

test('lead pipeline, summary, duplicate detection, and bulk update call expected endpoints', async () => {
  const requests: { url: string; method: string; body?: unknown }[] = []
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async (input, init) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      const body = init?.body ? JSON.parse(String(init.body)) : undefined
      requests.push({ url, method, body })

      if (url.includes('/leads/summary')) {
        return jsonResponse({
          total: 12,
          uncontacted: 3,
          followUpDue: 2,
          interested: 4,
          qualified: 2,
          closed: 1,
        })
      }
      if (url.includes('/leads/duplicates')) {
        return jsonResponse({ leads: [], students: [] })
      }
      if (url.includes('/leads/bulk')) {
        return jsonResponse({ updatedCount: 2, skippedCount: 1 })
      }
      return jsonResponse({
        data: [],
        pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
      })
    },
  })

  await client.listLeads({ pipeline: 'followUpDue', assignedEmployeeId: 'emp-1' })
  const summary = await client.getLeadsSummary()
  await client.findLeadDuplicates({ email: 'test@pel.test', phone: '+923001234567' })
  const bulk = await client.bulkUpdateLeads({
    leadIds: ['lead-1', 'lead-2', 'lead-3'],
    status: 'Interested',
    assignedEmployeeId: 'emp-2',
  })

  assert.equal(summary.followUpDue, 2)
  assert.deepEqual(bulk, { updatedCount: 2, skippedCount: 1 })
  assert.equal(
    requests[0].url,
    'https://api.example.test/api/v1/leads?pipeline=followUpDue&assignedEmployeeId=emp-1',
  )
  assert.equal(requests[1].url, 'https://api.example.test/api/v1/leads/summary')
  assert.equal(requests[1].method, 'GET')
  assert.equal(
    requests[2].url,
    'https://api.example.test/api/v1/leads/duplicates?email=test%40pel.test&phone=%2B923001234567',
  )
  assert.equal(requests[3].url, 'https://api.example.test/api/v1/leads/bulk')
  assert.equal(requests[3].method, 'POST')
  assert.deepEqual(requests[3].body, {
    leadIds: ['lead-1', 'lead-2', 'lead-3'],
    status: 'Interested',
    assignedEmployeeId: 'emp-2',
  })
})

test('getDashboardSummary accepts optional entityType and entityId on recent activity items', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async () =>
      jsonResponse({
        metrics: {
          totalStudents: { status: 'available', value: 4 },
          activeApplications: { status: 'available', value: 2 },
          newEnquiries: { status: 'available', value: 3 },
          visaApproved: { status: 'available', value: 1 },
        },
        applicationOverview: { status: 'available', breakdown: [] },
        upcomingDeadlines: { items: [] },
        tasksDue: { items: [] },
        recentActivity: {
          status: 'available',
          activities: [
            {
              id: 'act-1',
              person: 'Ali Raza',
              action: 'updated',
              subject: 'Student PEL-2026-0001',
              entityType: 'Student',
              entityId: 'stu-1',
              occurredAt: '2026-12-28T12:00:00.000Z',
              tone: 'blue',
            },
          ],
        },
      }),
  })

  const summary = await client.getDashboardSummary()
  assert.equal(summary.recentActivity.activities[0].entityType, 'Student')
  assert.equal(summary.recentActivity.activities[0].entityId, 'stu-1')
})

test('listArchived preserves documentMigrationPending notice from backend', async () => {
  const notice =
    'Document Trash requires database migration 20261228000000_trash_document_soft_delete to be applied.'
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async () =>
      jsonResponse({
        data: [],
        meta: { page: 1, pageSize: 25, total: 0, totalPages: 1 },
        documentMigrationPending: true,
        notice,
      }),
  })

  const res = await client.listArchived()
  assert.equal(res.documentMigrationPending, true)
  assert.equal(res.notice, notice)
})

test('clearRecentRecords calls DELETE workspace/recent', async () => {
  let capturedMethod = ''
  let capturedUrl = ''
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async (input, init) => {
      capturedUrl = String(input)
      capturedMethod = init?.method ?? 'GET'
      return jsonResponse({ cleared: true, count: 4 })
    },
  })

  const res = await client.clearRecentRecords()
  assert.equal(capturedMethod, 'DELETE')
  assert.equal(capturedUrl, 'https://api.example.test/api/v1/workspace/recent')
  assert.deepEqual(res, { cleared: true, count: 4 })
})

test('getStudentDetail preserves multiple linked applications and full activity types', async () => {
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async () =>
      jsonResponse({
        ...sampleStudentRecord,
        sourceLeadId: 'lead-1',
        applications: [
          {
            id: 'app-1',
            reference: 'APP-2026-0001',
            country: 'United Kingdom',
            university: 'University of Leeds',
            program: 'MSc Data Science',
            intake: 'September 2027',
            status: 'Submitted',
            visaStatus: 'NOT_STARTED',
            submissionDate: '2026-12-20',
            updatedAt: '2026-12-28T10:00:00.000Z',
          },
          {
            id: 'app-2',
            reference: 'APP-2026-0002',
            country: 'Canada',
            university: 'University of Toronto',
            program: 'MEng AI',
            intake: 'January 2028',
            status: 'Offer Received',
            visaStatus: 'DOCUMENTS_PREPARING',
            submissionDate: '2026-12-21',
            updatedAt: '2026-12-28T11:00:00.000Z',
          },
        ],
        documents: [],
        tasks: [],
        activity: [
          {
            id: 'a-1',
            action: 'lead.created',
            entityType: 'Lead',
            entityId: 'lead-1',
            metadata: { reference: 'LD-2026-0001' },
            createdAt: '2026-12-10T09:00:00.000Z',
            actor: { id: 'emp-1', firstName: 'Ali', lastName: 'Raza' },
          },
          {
            id: 'a-2',
            action: 'application.created',
            entityType: 'Application',
            entityId: 'app-2',
            metadata: { reference: 'APP-2026-0002', university: 'University of Toronto' },
            createdAt: '2026-12-21T09:00:00.000Z',
            actor: { id: 'emp-1', firstName: 'Ali', lastName: 'Raza' },
          },
          {
            id: 'a-3',
            action: 'task.completed',
            entityType: 'Task',
            entityId: 'task-1',
            metadata: { title: 'Collect IELTS transcript' },
            createdAt: '2026-12-22T09:00:00.000Z',
            actor: { id: 'emp-1', firstName: 'Ali', lastName: 'Raza' },
          },
        ],
      }),
  })

  const detail = await client.getStudentDetail('stu-1')
  assert.equal(detail.applications.length, 2)
  assert.deepEqual(
    detail.applications.map((a) => a.reference),
    ['APP-2026-0001', 'APP-2026-0002'],
  )
  assert.deepEqual(
    detail.activity.map((a) => a.entityType),
    ['Lead', 'Application', 'Task'],
  )
})
