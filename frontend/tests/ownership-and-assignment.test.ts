import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createApiClient, type SessionTokenStorage } from '../src/api/apiClient.ts'
import {
  formatAssignedLabel,
  formatPersonName,
} from '../src/components/ui/ownershipLabel.ts'

function createMemoryStorage(initialToken: string | null = 'token-abc'): SessionTokenStorage {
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

test('formatAssignedLabel separates visibility from ownership strictly by assignedEmployeeId', () => {
  const empAId = 'emp-a-uuid'
  const empBId = 'emp-b-uuid'

  assert.equal(
    formatAssignedLabel(empAId, { firstName: 'Sana', lastName: 'Counselor' }, empAId),
    'Assigned to you',
  )
  assert.equal(
    formatAssignedLabel(empBId, { firstName: 'Hamza', lastName: 'Officer' }, empAId),
    'Hamza Officer',
  )
  assert.equal(
    formatAssignedLabel(empBId, 'Hamza Officer', empAId),
    'Hamza Officer',
  )
  assert.equal(formatAssignedLabel(null, null, empAId), 'Unassigned')
  assert.equal(formatAssignedLabel(null, '', empAId), 'Unassigned')
  assert.equal(formatAssignedLabel(empBId, '', empAId), 'Assigned employee')
  assert.equal(
    formatPersonName({ firstName: 'Amina', lastName: 'Admin' }),
    'Amina Admin',
  )
  assert.equal(formatPersonName(null, 'System'), 'System')
})

test('listAssignableEmployees calls /employees/assignable with permission and filters to ACTIVE members', async () => {
  const urls: string[] = []
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async (input) => {
      urls.push(String(input))
      return jsonResponse([
        {
          id: 'emp-a',
          firstName: 'Sana',
          lastName: 'Counselor',
          email: 'sana@pel.test',
          jobTitle: 'Counselor',
          department: 'Admissions',
          status: 'ACTIVE',
        },
        {
          id: 'emp-old',
          firstName: 'Old',
          lastName: 'Member',
          email: 'old@pel.test',
          jobTitle: null,
          department: null,
          status: 'DEACTIVATED',
        },
      ])
    },
  })

  const employees = await client.listAssignableEmployees('tasks.assign')
  assert.equal(
    urls[0],
    'https://api.example.test/api/v1/employees/assignable?permission=tasks.assign',
  )
  assert.deepEqual(
    employees.map((e) => e.id),
    ['emp-a'],
  )
})

test('listStudents and listTasks pass assignedEmployeeId filter for personal ownership queries', async () => {
  const urls: string[] = []
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async (input) => {
      urls.push(String(input))
      return jsonResponse({
        data: [],
        pagination: { page: 1, pageSize: 5, total: 0, totalPages: 0 },
      })
    },
  })

  await client.listStudents({
    assignedEmployeeId: 'emp-a',
    page: 1,
    pageSize: 5,
    sortBy: 'createdAt',
    sortOrder: 'desc',
  })
  await client.listTasks({ view: 'open', assignedEmployeeId: 'emp-a', page: 1, pageSize: 12 })

  assert.ok(urls[0].includes('assignedEmployeeId=emp-a'))
  assert.ok(urls[1].includes('view=open'))
  assert.ok(urls[1].includes('assignedEmployeeId=emp-a'))
})

test('EmployeeDashboard and TaskManagement keep ownership strictly scoped and separate creator from assignee', () => {
  const dashboardSrc = readFileSync(
    new URL('../src/components/EmployeeDashboard.tsx', import.meta.url),
    'utf8',
  )
  assert.ok(dashboardSrc.includes('assignedEmployeeId: currentUserId'))
  assert.ok(!dashboardSrc.includes('summary?.metrics.totalStudents'))
  assert.ok(!dashboardSrc.includes('summary?.tasksDue.overdueCount'))
  assert.ok(!dashboardSrc.includes('fallbackDueItems'))

  const tasksSrc = readFileSync(
    new URL('../src/features/tasks/TaskManagement.tsx', import.meta.url),
    'utf8',
  )
  assert.ok(tasksSrc.includes('Created by'))
  assert.ok(tasksSrc.includes('formatAssignedLabel('))
  assert.ok(tasksSrc.includes("listAssignableEmployees('tasks.assign')"))
  assert.ok(!tasksSrc.includes('<option value="">Myself</option>'))
})

test('three-employee ownership matrix persists across refreshes and account switches for students, tasks, and dashboards', async () => {
  const empA = { id: 'emp-a', firstName: 'Sana', lastName: 'Counselor', email: 'sana@pel.test' }
  const empB = { id: 'emp-b', firstName: 'Hamza', lastName: 'Officer', email: 'hamza@pel.test' }
  const empC = { id: 'emp-c', firstName: 'Zain', lastName: 'Peer', email: 'zain@pel.test' }
  const directory = new Map([
    [empA.id, empA],
    [empB.id, empB],
    [empC.id, empC],
  ])

  const studentsStore = [
    { id: 'stu-a', reference: 'PEL-2026-0001', fullName: 'Student A', assignedEmployeeId: empA.id },
    { id: 'stu-b', reference: 'PEL-2026-0002', fullName: 'Student B', assignedEmployeeId: empB.id },
    { id: 'stu-c', reference: 'PEL-2026-0003', fullName: 'Student C', assignedEmployeeId: empC.id },
    { id: 'stu-u', reference: 'PEL-2026-0004', fullName: 'Student U', assignedEmployeeId: null },
  ]
  const tasksStore: Array<{
    id: string
    title: string
    status: string
    createdByUserId: string
    assignedEmployeeId: string | null
  }> = []

  const makeStudentPayload = (row: (typeof studentsStore)[number]) => {
    const owner = row.assignedEmployeeId ? directory.get(row.assignedEmployeeId) ?? null : null
    return {
      id: row.id,
      organizationId: 'org-1',
      reference: row.reference,
      fullName: row.fullName,
      email: `${row.id}@student.test`,
      phone: '+923001112233',
      dateOfBirth: '2002-01-01T00:00:00.000Z',
      city: 'Lahore',
      educationLevel: 'Bachelor',
      previousQualification: 'FSc',
      academicScore: '85%',
      intendedDestination: 'UK',
      intendedDegree: 'MSc',
      preferredSubject: 'CS',
      assignedEmployeeId: row.assignedEmployeeId,
      assignedEmployee: owner,
      status: 'In progress',
      notes: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      academicHistory: [],
    }
  }

  const makeTaskPayload = (row: (typeof tasksStore)[number]) => ({
    id: row.id,
    title: row.title,
    status: row.status,
    category: 'Documents',
    priority: 'HIGH',
    dueAt: '2027-02-01T12:00:00.000Z',
    assignedEmployeeId: row.assignedEmployeeId,
    assignedEmployee: row.assignedEmployeeId ? directory.get(row.assignedEmployeeId) ?? null : null,
    createdByUserId: row.createdByUserId,
    createdBy: directory.get(row.createdByUserId) ?? null,
    statusHistory: [],
    followUps: [],
  })

  // Create a fresh client instance per "login / refresh" to verify server-backed state.
  const loginAs = (token: string) =>
    createApiClient({
      baseUrl: 'https://api.example.test/api/v1',
      tokenStorage: createMemoryStorage(token),
      fetcher: async (input, init) => {
        const url = new URL(String(input))
        const method = init?.method ?? 'GET'
        const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined

        if (url.pathname.endsWith('/students') && method === 'GET') {
          const assignee = url.searchParams.get('assignedEmployeeId')
          const rows = assignee
            ? studentsStore.filter((row) => row.assignedEmployeeId === assignee)
            : studentsStore
          return jsonResponse({
            data: rows.map(makeStudentPayload),
            pagination: { page: 1, pageSize: 20, total: rows.length, totalPages: 1 },
          })
        }
        if (url.pathname.endsWith('/tasks') && method === 'POST') {
          const created = {
            id: 'task-1',
            title: String(body?.title ?? ''),
            status: 'PENDING',
            createdByUserId: empA.id,
            assignedEmployeeId: (body?.assignedEmployeeId as string | null) ?? null,
          }
          tasksStore.push(created)
          return jsonResponse(makeTaskPayload(created), 201)
        }
        if (url.pathname.endsWith('/tasks/task-1') && method === 'PATCH') {
          const task = tasksStore[0]
          if (body && 'assignedEmployeeId' in body) {
            task.assignedEmployeeId = (body.assignedEmployeeId as string | null) ?? null
          }
          return jsonResponse(makeTaskPayload(task))
        }
        if (url.pathname.endsWith('/tasks') && method === 'GET') {
          const assignee = url.searchParams.get('assignedEmployeeId')
          const rows = assignee
            ? tasksStore.filter((row) => row.assignedEmployeeId === assignee)
            : tasksStore
          return jsonResponse({
            data: rows.map(makeTaskPayload),
            pagination: { page: 1, pageSize: 20, total: rows.length, totalPages: 1 },
          })
        }
        return jsonResponse({ message: 'Unexpected route' }, 404)
      },
    })

  // 1. All 3 employees view all students; each sees "Assigned to you" ONLY on their own student.
  for (const [viewer, ownStudentId] of [
    [empA, 'stu-a'],
    [empB, 'stu-b'],
    [empC, 'stu-c'],
  ] as const) {
    const client = loginAs(`token-${viewer.id}`)
    const allStudents = await client.listStudents({
      page: 1,
      pageSize: 20,
      sortBy: 'createdAt',
      sortOrder: 'asc',
    })
    assert.equal(allStudents.data.length, 4)
    for (const student of allStudents.data) {
      const label = formatAssignedLabel(
        student.assignedEmployeeId,
        student.assignedEmployee,
        viewer.id,
      )
      if (student.id === ownStudentId) {
        assert.equal(label, 'Assigned to you')
      } else if (student.id === 'stu-u') {
        assert.equal(label, 'Unassigned')
      } else {
        const expectedOwner = directory.get(student.assignedEmployeeId!)!
        assert.equal(label, `${expectedOwner.firstName} ${expectedOwner.lastName}`)
      }
    }
  }

  // 2. Employee A creates a task and assigns it to Employee B.
  await loginAs('token-emp-a').createTask({
    title: 'Collect passport copy',
    category: 'Documents',
    dueAt: '2027-02-01',
    assignedEmployeeId: empB.id,
  })

  for (const viewer of [empA, empB, empC]) {
    const freshClient = loginAs(`refresh-${viewer.id}`)
    const taskList = await freshClient.listTasks({ view: 'open' })
    const task = taskList.data[0]
    assert.equal(formatPersonName(task.createdBy), 'Sana Counselor')
    assert.equal(
      formatAssignedLabel(task.assignedEmployeeId, task.assignedEmployee, viewer.id),
      viewer.id === empB.id ? 'Assigned to you' : 'Hamza Officer',
    )
    const personal = await freshClient.listTasks({
      view: 'open',
      assignedEmployeeId: viewer.id,
    })
    assert.equal(personal.pagination.total, viewer.id === empB.id ? 1 : 0)
  }

  // 3. Reassign task from Employee B to Employee C and verify all dashboards refresh accurately.
  await loginAs('token-emp-a').updateTask('task-1', {
    assignedEmployeeId: empC.id,
  })

  for (const viewer of [empA, empB, empC]) {
    const freshClient = loginAs(`relogin-${viewer.id}`)
    const task = (await freshClient.listTasks({ view: 'open' })).data[0]
    assert.equal(formatPersonName(task.createdBy), 'Sana Counselor')
    assert.equal(
      formatAssignedLabel(task.assignedEmployeeId, task.assignedEmployee, viewer.id),
      viewer.id === empC.id ? 'Assigned to you' : 'Zain Peer',
    )
    const personal = await freshClient.listTasks({
      view: 'open',
      assignedEmployeeId: viewer.id,
    })
    assert.equal(personal.pagination.total, viewer.id === empC.id ? 1 : 0)
  }
})
