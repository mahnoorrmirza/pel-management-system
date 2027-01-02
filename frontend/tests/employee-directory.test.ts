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

test('getEmployeeDirectoryAccess enforces strict separation for employee, misconfigured employee, manager, and admin roles', async () => {
  const { getEmployeeDirectoryAccess } = await import('../src/auth/navigation.ts')

  const makeAccount = (
    roleKey: 'employee' | 'manager' | 'admin',
    permissions: string[],
  ) => ({
    id: `user-${roleKey}`,
    organizationId: 'org-1',
    email: `${roleKey}@pakeurolinks.test`,
    firstName: 'Test',
    lastName: roleKey,
    phone: null,
    roles: [{ id: `role-${roleKey}`, key: roleKey, name: roleKey }],
    permissions,
  })

  // Regular employee gets read-only directory access only.
  assert.deepEqual(
    getEmployeeDirectoryAccess(makeAccount('employee', ['students.view', 'tasks.view'])),
    {
      isAdmin: false,
      isEmployeeOnly: true,
      canViewManagement: false,
      canManage: false,
      canViewRoles: false,
      canManageRoles: false,
    },
  )

  // Even if misconfigured DB rows grant employees.view/manage or roles.manage to an employee-only account,
  // UI access stays strictly read-only.
  assert.deepEqual(
    getEmployeeDirectoryAccess(
      makeAccount('employee', [
        'employees.view',
        'employees.manage',
        'roles.view',
        'roles.manage',
      ]),
    ),
    {
      isAdmin: false,
      isEmployeeOnly: true,
      canViewManagement: false,
      canManage: false,
      canViewRoles: false,
      canManageRoles: false,
    },
  )

  // Manager retains existing read-only employee/role view permissions without edit/manage capabilities.
  assert.deepEqual(
    getEmployeeDirectoryAccess(
      makeAccount('manager', ['employees.view', 'employees.view.team', 'roles.view']),
    ),
    {
      isAdmin: false,
      isEmployeeOnly: false,
      canViewManagement: true,
      canManage: false,
      canViewRoles: true,
      canManageRoles: false,
    },
  )

  // Administrator retains full employee and role management capabilities.
  assert.deepEqual(getEmployeeDirectoryAccess(makeAccount('admin', [])), {
    isAdmin: true,
    isEmployeeOnly: false,
    canViewManagement: true,
    canManage: true,
    canViewRoles: true,
    canManageRoles: true,
  })
})

test('Team directory UI contract gives employees only View and uses readable theme tokens in both light and dark modes', async () => {
  const { readFile } = await import('node:fs/promises')
  const [mgmtSource, modalSource, employeesCss, designTokensCss, pel20ThemeCss] =
    await Promise.all([
      readFile(new URL('../src/features/employees/EmployeeManagement.tsx', import.meta.url), 'utf8'),
      readFile(new URL('../src/features/employees/EmployeeProfileModal.tsx', import.meta.url), 'utf8'),
      readFile(new URL('../src/features/employees/Employees.css', import.meta.url), 'utf8'),
      readFile(new URL('../src/styles/design-tokens.css', import.meta.url), 'utf8'),
      readFile(new URL('../src/styles/pel20-theme.css', import.meta.url), 'utf8'),
    ])

  // EmployeeManagement uses the shared hardened helper and exact "View" button label in read-only mode.
  assert.ok(mgmtSource.includes('getEmployeeDirectoryAccess(state.user)'))
  assert.ok(!mgmtSource.includes('View profile'))
  assert.ok(mgmtSource.includes('if (!canManage) return'))
  assert.ok(mgmtSource.includes('canManage\n              ? () => {'))

  // EmployeeProfileModal keeps manager & direct-report navigation, Close, and hides Edit profile unless onEdit is passed.
  assert.ok(modalSource.includes('onSelectEmployee(display.manager!.id)'))
  assert.ok(modalSource.includes('onSelectEmployee(report.id)'))
  assert.ok(modalSource.includes('{onEdit && display && ('))
  assert.ok(modalSource.includes('This profile is read-only.'))

  // Employees.css must not hardcode dark navy hex colors that become invisible on the dark-mode modal.
  const modalBlock = employeesCss.slice(employeesCss.indexOf('.employee-profile-modal {'))
  assert.equal(/#[0-9a-fA-F]{3,6}/.test(modalBlock), false)
  assert.ok(modalBlock.includes('var(--color-text)'))
  assert.ok(modalBlock.includes('var(--color-text-secondary)'))
  assert.ok(modalBlock.includes('var(--color-surface-raised)'))
  assert.ok(modalBlock.includes('var(--accent-ink)'))

  // Verify WCAG AA contrast (>= 4.5:1) for key modal text/background pairs in both light and dark themes.
  const relativeLuminance = (hex: string) => {
    const clean = hex.replace('#', '')
    const rgb = [0, 2, 4].map((i) => Number.parseInt(clean.slice(i, i + 2), 16) / 255)
    const lin = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
  }
  const contrastRatio = (a: string, b: string) => {
    const la = relativeLuminance(a)
    const lb = relativeLuminance(b)
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
  }
  const extractToken = (css: string, sectionMarker: string, token: string) => {
    const section = css.slice(css.indexOf(sectionMarker))
    const match = section.match(new RegExp(`${token}:\\s*(#[0-9a-fA-F]{6})`))
    assert.ok(match, `Missing token ${token} in ${sectionMarker}`)
    return match[1]
  }

  for (const theme of ['light', 'dark'] as const) {
    const marker = `:root[data-theme='${theme}']`
    const bg = extractToken(designTokensCss, marker, '--color-surface-raised')
    const text = extractToken(designTokensCss, marker, '--color-text')
    const secondary = extractToken(designTokensCss, marker, '--color-text-secondary')
    const accentInk = extractToken(
      pel20ThemeCss,
      theme === 'dark' ? marker : ':root {',
      '--accent-ink',
    )
    assert.ok(contrastRatio(text, bg) >= 7, `${theme} primary text contrast too low`)
    assert.ok(contrastRatio(secondary, bg) >= 4.5, `${theme} secondary text contrast too low`)
    assert.ok(contrastRatio(accentInk, bg) >= 4.5, `${theme} gold link contrast too low`)
  }
})

