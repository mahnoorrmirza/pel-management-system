import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ApiError,
  createApiClient,
  isEmployeeDirectoryProfileRecord,
  isEmployeeDirectoryRecord,
  isSafeProfilePhotoDataUrl,
  type EmployeeDirectoryProfileRecord,
  type EmployeeDirectoryRecord,
  type SessionTokenStorage,
} from '../src/api/apiClient.ts'

function createMemoryStorage(initialToken = 'test-token'): SessionTokenStorage {
  let token: string | null = initialToken
  return {
    getToken: () => token,
    setToken: (next) => {
      token = next
    },
    clearToken: () => {
      token = null
    },
  }
}

const baseDirectoryEntry: EmployeeDirectoryRecord = {
  id: 'ab89d8ce-66d5-4db4-b33c-50be0ddb225f',
  firstName: 'Usman',
  lastName: 'Tariq',
  email: 'usman@pakeurolinks.test',
  phone: '+92 300 2222222',
  jobTitle: 'Senior Counsellor',
  department: 'Admissions',
  joiningDate: '2025-03-10T00:00:00.000Z',
  managerId: 'cc89d8ce-66d5-4db4-b33c-50be0ddb225f',
  manager: {
    id: 'cc89d8ce-66d5-4db4-b33c-50be0ddb225f',
    firstName: 'Ayesha',
    lastName: 'Malik',
    jobTitle: 'Branch Manager',
    department: 'Operations',
  },
  status: 'ACTIVE',
  profilePhotoDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
  roles: [{ id: 'role-emp', key: 'employee', name: 'Employee' }],
}

const fullDirectoryProfile: EmployeeDirectoryProfileRecord = {
  ...baseDirectoryEntry,
  directReports: [
    {
      id: '143ca303-67a4-4f4f-91e8-47d1e4d8793c',
      firstName: 'Sara',
      lastName: 'Ali',
      jobTitle: 'Junior Counsellor',
      department: 'Admissions',
    },
  ],
}

test('isSafeProfilePhotoDataUrl accepts only png/jpeg/webp base64 data URLs within size limit', () => {
  assert.equal(isSafeProfilePhotoDataUrl('data:image/png;base64,iVBORw0KGgo='), true)
  assert.equal(isSafeProfilePhotoDataUrl('data:image/jpeg;base64,/9j/4AAQ'), true)
  assert.equal(isSafeProfilePhotoDataUrl('data:image/webp;base64,UklGRh4='), true)

  assert.equal(isSafeProfilePhotoDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false)
  assert.equal(isSafeProfilePhotoDataUrl('javascript:alert(1)'), false)
  assert.equal(isSafeProfilePhotoDataUrl('https://evil.example/photo.png'), false)
  assert.equal(
    isSafeProfilePhotoDataUrl(`data:image/png;base64,${'A'.repeat(2_800_001)}`),
    false,
  )
  assert.equal(isSafeProfilePhotoDataUrl(null), false)
})

test('directory validators accept valid records and reject unsafe photos or malformed shapes', () => {
  assert.equal(isEmployeeDirectoryRecord(baseDirectoryEntry), true)
  assert.equal(isEmployeeDirectoryProfileRecord(fullDirectoryProfile), true)

  assert.equal(
    isEmployeeDirectoryRecord({
      ...baseDirectoryEntry,
      profilePhotoDataUrl: 'data:image/svg+xml;base64,PHN2Zz4=',
    }),
    false,
  )
  assert.equal(
    isEmployeeDirectoryRecord({
      ...baseDirectoryEntry,
      profilePhotoDataUrl: 'javascript:alert(1)',
    }),
    false,
  )
  assert.equal(
    isEmployeeDirectoryRecord({
      ...baseDirectoryEntry,
      roles: [{ id: 'r1' }],
    }),
    false,
  )
  assert.equal(
    isEmployeeDirectoryProfileRecord({
      ...baseDirectoryEntry,
      directReports: 'not-an-array',
    }),
    false,
  )
})

test('apiClient.listEmployeeDirectory calls GET employees/directory with optional search', async () => {
  const requestedUrls: string[] = []
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async (input) => {
      requestedUrls.push(String(input))
      return new Response(JSON.stringify([baseDirectoryEntry]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    },
  })

  const all = await client.listEmployeeDirectory()
  assert.equal(all.length, 1)
  assert.equal(all[0].email, 'usman@pakeurolinks.test')

  const searched = await client.listEmployeeDirectory('  Usman  ')
  assert.equal(searched.length, 1)

  assert.deepEqual(requestedUrls, [
    'https://api.example.test/api/v1/employees/directory',
    'https://api.example.test/api/v1/employees/directory?search=Usman',
  ])
})

test('apiClient.getEmployeeDirectoryProfile calls GET employees/directory/:id and rejects malformed responses', async () => {
  let requestedUrl = ''
  const client = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async (input) => {
      requestedUrl = String(input)
      return new Response(JSON.stringify(fullDirectoryProfile), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    },
  })

  const profile = await client.getEmployeeDirectoryProfile(fullDirectoryProfile.id)
  assert.equal(
    requestedUrl,
    `https://api.example.test/api/v1/employees/directory/${fullDirectoryProfile.id}`,
  )
  assert.equal(profile.directReports.length, 1)
  assert.equal(profile.directReports[0].firstName, 'Sara')

  const invalidClient = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    tokenStorage: createMemoryStorage(),
    fetcher: async () =>
      new Response(
        JSON.stringify({
          ...fullDirectoryProfile,
          profilePhotoDataUrl: 'javascript:alert(1)',
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
  })

  await assert.rejects(
    () => invalidClient.getEmployeeDirectoryProfile(fullDirectoryProfile.id),
    (err: unknown) => err instanceof ApiError && err.kind === 'invalid-response',
  )
})
