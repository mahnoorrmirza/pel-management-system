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
  'Archived records': PAGE_LABELS.settings,
  'Recycle Bin': PAGE_LABELS.settings,
  Archive: PAGE_LABELS.settings,
  Trash: PAGE_LABELS.settings,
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
 * - Employee: Dashboard, Students, Applications, My Tasks, Team (read-only directory), Settings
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
  // Team directory is readable by all authenticated same-organization users.
  // Management tabs and mutations stay gated by employees.view / employees.manage / roles.* inside the page and API.
  nav.push({ label: PAGE_LABELS.team, icon: 'employees' })
  if (!isEmployeeOnly && hasAnyPermission(user, ['reports.view.all', 'reports.view.team'])) {
    nav.push({ label: PAGE_LABELS.reports, icon: 'reports' })
  }

  // Settings is always available in navigation for every role (scoped internally; Trash lives under Settings → Trash).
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

export function getEmployeeDirectoryAccess(user: AuthenticatedUser | null | undefined): {
  isAdmin: boolean
  isEmployeeOnly: boolean
  canViewManagement: boolean
  canManage: boolean
  canViewRoles: boolean
  canManageRoles: boolean
} {
  if (!user) {
    return {
      isAdmin: false,
      isEmployeeOnly: true,
      canViewManagement: false,
      canManage: false,
      canViewRoles: false,
      canManageRoles: false,
    }
  }
  const perms = user.permissions ?? []
  const isAdmin = isAdminUser(user)
  const isEmployeeOnly = isEmployeeOnlyUser(user)
  return {
    isAdmin,
    isEmployeeOnly,
    canViewManagement: !isEmployeeOnly && (isAdmin || perms.includes('employees.view')),
    canManage: !isEmployeeOnly && (isAdmin || perms.includes('employees.manage')),
    canViewRoles:
      !isEmployeeOnly &&
      (isAdmin || perms.includes('roles.view') || perms.includes('roles.manage')),
    canManageRoles: !isEmployeeOnly && (isAdmin || perms.includes('roles.manage')),
  }
}

export function getSettingsAccess(user: AuthenticatedUser | null | undefined): {
  isAdmin: boolean
  isEmployeeOnly: boolean
  canOrg: boolean
  canOptions: boolean
  canFields: boolean
  canDeleteSharedConfig: boolean
  canTrash: boolean
} {
  if (!user) {
    return {
      isAdmin: false,
      isEmployeeOnly: true,
      canOrg: false,
      canOptions: false,
      canFields: false,
      canDeleteSharedConfig: false,
      canTrash: false,
    }
  }
  const perms = user.permissions ?? []
  const isAdmin = isAdminUser(user)
  const isEmployeeOnly = isEmployeeOnlyUser(user)
  return {
    isAdmin,
    isEmployeeOnly,
    canOrg: !isEmployeeOnly && (isAdmin || perms.includes('settings.org.manage')),
    canOptions: isAdmin || perms.includes('settings.options.manage'),
    canFields: isAdmin || perms.includes('settings.fields.manage'),
    canDeleteSharedConfig: isAdmin,
    canTrash:
      isAdmin ||
      perms.includes('students.view') ||
      (!isEmployeeOnly && perms.includes('leads.view')) ||
      perms.includes('applications.view') ||
      perms.includes('tasks.view') ||
      perms.includes('documents.view'),
  }
}


