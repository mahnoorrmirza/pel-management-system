import assert from 'node:assert/strict'
import test from 'node:test'
import type { AuthenticatedUser } from '../src/api/apiClient.ts'
import {
  DASHBOARD_GREETING_TEMPLATES,
  getSessionGreeting,
  LOGIN_GREETING,
  selectSessionGreeting,
} from '../src/auth/dashboardGreeting.ts'
import {
  getAllowedNavigation,
  getHomePageOptions,
  normalizePageName,
} from '../src/auth/navigation.ts'

function makeUser(roleKey: 'admin' | 'manager' | 'employee', permissions: string[]): AuthenticatedUser {
  return {
    id: `user-${roleKey}`,
    organizationId: 'org-1',
    firstName: 'Amina',
    lastName: 'Khan',
    email: `${roleKey}@pakeurolinks.com`,
    status: 'ACTIVE',
    mustChangePassword: false,
    roles: [{ id: `role-${roleKey}`, key: roleKey, name: roleKey }],
    permissions,
    organization: {
      id: 'org-1',
      name: 'Pak Euro Links',
      slug: 'pak-euro-links',
    },
  }
}

test('administrator navigation follows exact order without standalone Documents', () => {
  const admin = makeUser('admin', [])
  const { navigation, allowedPages, canManageSettings, isEmployeeOnly } = getAllowedNavigation(admin)
  assert.deepEqual(
    navigation.map((item) => item.label),
    ['Dashboard', 'Enquiries', 'Students', 'Applications', 'My Tasks', 'Team', 'Reports', 'Settings'],
  )
  assert.equal(allowedPages.has('Documents'), false)
  assert.equal(canManageSettings, true)
  assert.equal(isEmployeeOnly, false)
})

test('manager navigation follows exact order and excludes org-admin settings management', () => {
  const manager = makeUser('manager', [
    'leads.view',
    'students.view',
    'applications.view',
    'documents.view',
    'tasks.view',
    'employees.view',
    'reports.view.team',
  ])
  const { navigation, allowedPages, canManageSettings, isEmployeeOnly } = getAllowedNavigation(manager)
  assert.deepEqual(
    navigation.map((item) => item.label),
    ['Dashboard', 'Enquiries', 'Students', 'Applications', 'My Tasks', 'Team', 'Reports', 'Settings'],
  )
  assert.equal(allowedPages.has('Documents'), false)
  assert.equal(canManageSettings, false)
  assert.equal(isEmployeeOnly, false)
})

test('employee navigation shows read-only Team directory and strictly hides Enquiries, Reports, and Documents even with extra permissions', () => {
  const employee = makeUser('employee', [
    'students.view',
    'applications.view',
    'documents.view',
    'tasks.view',
    // Even if misconfigured with elevated view perms, employee-only nav blocks these.
    'leads.view',
    'employees.view',
    'reports.view.team',
  ])
  const { navigation, allowedPages, isEmployeeOnly } = getAllowedNavigation(employee)
  assert.deepEqual(
    navigation.map((item) => item.label),
    ['Dashboard', 'Students', 'Applications', 'My Tasks', 'Team', 'Settings'],
  )
  assert.equal(allowedPages.has('Enquiries'), false)
  assert.equal(allowedPages.has('Team'), true)
  assert.equal(allowedPages.has('Reports'), false)
  assert.equal(allowedPages.has('Documents'), false)
  assert.equal(isEmployeeOnly, true)
})

test('home page options exclude Trash and Settings and map legacy aliases safely', () => {
  const employee = makeUser('employee', ['students.view', 'applications.view', 'tasks.view'])
  assert.deepEqual(getHomePageOptions(employee), [
    'Dashboard',
    'Students',
    'Applications',
    'My Tasks',
    'Team',
  ])
  assert.equal(normalizePageName('Leads & Enquiries'), 'Enquiries')
  assert.equal(normalizePageName('Tasks & Follow-ups'), 'My Tasks')
  assert.equal(normalizePageName('Employees'), 'Team')
  assert.equal(normalizePageName('Archived records'), 'Settings')
  assert.equal(normalizePageName('Recycle Bin'), 'Settings')
  assert.equal(normalizePageName('Archive'), 'Settings')
  assert.equal(normalizePageName('Trash'), 'Settings')
  assert.equal(normalizePageName('Documents'), 'Dashboard')
})

test('login greeting stays exact and dashboard greetings personalize with real name', () => {
  assert.equal(LOGIN_GREETING, "Oh, look who's back.")
  assert.equal(
    DASHBOARD_GREETING_TEMPLATES.includes(LOGIN_GREETING),
    false,
  )
  assert.ok(DASHBOARD_GREETING_TEMPLATES.length >= 6)
  for (const template of DASHBOARD_GREETING_TEMPLATES) {
    assert.ok(template.includes('{name}'), `Template missing {name}: ${template}`)
  }

  const picked = selectSessionGreeting('Amina')
  assert.ok(picked.includes('Amina'))
  assert.notEqual(picked, LOGIN_GREETING)

  const current = getSessionGreeting('Amina')
  assert.ok(current.includes('Amina'))
  assert.notEqual(current, LOGIN_GREETING)
})
