import type { AuthenticatedUser } from '../api/apiClient'
import type { NavItem } from '../components/Sidebar'

export const PAGE_LABELS = {
  dashboard: 'Dashboard',
  enquiries: 'Enquiries',
  students: 'Students',
  applications: 'Applications',
  tasks: 'My Tasks',
  team: 'Team',
  reports: 'Reports',
  trash: 'Trash',
  settings: 'Settings',
} as const

export type AppPage = (typeof PAGE_LABELS)[keyof typeof PAGE_LABELS]

const LEGACY_PAGE_ALIASES: Record<string, AppPage> = {
  'Leads & Enquiries': PAGE_LABELS.enquiries,
  'Tasks & Follow-ups': PAGE_LABELS.tasks,
  Employees: PAGE_LABELS.team,
  Documents: PAGE_LABELS.dashboard,
  'Archived records': PAGE_LABELS.trash,
  'Recycle Bin': PAGE_LABELS.trash,
  Archive: PAGE_LABELS.trash,
}

export function normalizePageName(page: string | null | undefined): string {
  if (!page) return PAGE_LABELS.dashboard
  const trimmed = page.trim()
  return LEGACY_PAGE_ALIASES[trimmed] ?? trimmed
}

export function isAdminUser(user: AuthenticatedUser): boolean {
  return user.roles.some((r) => r.key === 'admin')
}

export function isManagerUser(user: AuthenticatedUser): boolean {
  return user.roles.some((r) => r.key === 'manager')
}

export function isEmployeeOnlyUser(user: AuthenticatedUser): boolean {
  return user.roles.length > 0 && user.roles.every((r) => r.key === 'employee')
}

export function hasAnyPermission(user: AuthenticatedUser, keys: string[]): boolean {
  if (isAdminUser(user)) return true
  return keys.some((k) => user.permissions.includes(k))
}

/**
 * Computes exact role-specific sidebar navigation order:
 * - Administrator / Manager: Dashboard, Enquiries, Students, Applications, My Tasks, Team, Reports, Settings
 * - Employee: Dashboard, Students, Applications, My Tasks, Settings
 */
export function getAllowedNavigation(user: AuthenticatedUser): {
  navigation: NavItem[]
  allowedPages: Set<string>
  canManageSettings: boolean
  isEmployeeOnly: boolean
  isAdmin: boolean
  isManager: boolean
} {
  const isAdmin = isAdminUser(user)
  const isManager = isManagerUser(user)
  const isEmployeeOnly = isEmployeeOnlyUser(user)

  const nav: NavItem[] = [{ label: PAGE_LABELS.dashboard, icon: 'dashboard' }]

  if (!isEmployeeOnly && hasAnyPermission(user, ['leads.view'])) {
    nav.push({ label: PAGE_LABELS.enquiries, icon: 'leads' })
  }
  if (hasAnyPermission(user, ['students.view'])) {
    nav.push({ label: PAGE_LABELS.students, icon: 'students' })
  }
  if (hasAnyPermission(user, ['applications.view'])) {
    nav.push({ label: PAGE_LABELS.applications, icon: 'applications' })
  }
  if (hasAnyPermission(user, ['tasks.view'])) {
    nav.push({ label: PAGE_LABELS.tasks, icon: 'tasks' })
  }
  if (!isEmployeeOnly && hasAnyPermission(user, ['employees.view'])) {
    nav.push({ label: PAGE_LABELS.team, icon: 'employees' })
  }
  if (!isEmployeeOnly && hasAnyPermission(user, ['reports.view.all', 'reports.view.team'])) {
    nav.push({ label: PAGE_LABELS.reports, icon: 'reports' })
  }

  if (
    hasAnyPermission(user, [
      'students.view',
      'leads.view',
      'applications.view',
      'tasks.view',
      'documents.view',
    ])
  ) {
    nav.push({ label: PAGE_LABELS.trash, icon: 'trash' })
  }

  // Settings is always available in navigation for every role (scoped internally).
  nav.push({ label: PAGE_LABELS.settings, icon: 'settings' })

  const canManageSettings =
    isAdmin ||
    hasAnyPermission(user, [
      'settings.org.manage',
      'settings.options.manage',
      'settings.fields.manage',
    ])

  const allowedPages = new Set(nav.map((item) => item.label))

  return {
    navigation: nav,
    allowedPages,
    canManageSettings,
    isEmployeeOnly,
    isAdmin,
    isManager,
  }
}

export function getHomePageOptions(user: AuthenticatedUser): AppPage[] {
  const { navigation } = getAllowedNavigation(user)
  return navigation
    .map((item) => item.label as AppPage)
    .filter((label) => label !== PAGE_LABELS.settings && label !== PAGE_LABELS.trash)
}
