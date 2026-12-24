import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiClient, ApiError, type AuthenticatedUser } from './api/apiClient'
import { useAuth } from './auth/AuthContext'
import { getSessionGreeting } from './auth/dashboardGreeting'
import { useSessionSecurity } from './auth/useSessionSecurity'
import LoginPage from './auth/LoginPage'
import ActivityFeed from './components/ActivityFeed'
import ApplicationOverview from './components/ApplicationOverview'
import DashboardSnapshot from './components/DashboardSnapshot'
import Drawer from './components/Drawer'
import SearchableSelect from './components/SearchableSelect'
import Sidebar, { type NavItem } from './components/Sidebar'
import StatCard from './components/StatCard'
import TopBar from './components/TopBar'
import ToastStack, { type ToastMessage } from './components/Toast'
import { WorkspaceQuickPanel } from './components/WorkspaceBar'
import { UiModal } from './components/ui/Ui'
import ApplicationManagement from './features/applications/ApplicationManagement'
import DocumentManagement from './features/documents/DocumentManagement'
import EmployeeManagement from './features/employees/EmployeeManagement'
import LeadsEnquiries from './features/leads/LeadsEnquiries'
import ReportsAnalytics from './features/reports/ReportsAnalytics'
import { useWorkspaceSettings } from './settings/WorkspaceSettingsContext'
import StudentManagement from './features/students/StudentManagement'
import TaskManagement from './features/tasks/TaskManagement'
import type { SearchPage } from './features/global-search/types'
import type {
  DashboardMetric,
  DashboardSummary,
  Statistic,
} from './data/dashboardData'
import './styles/pel20-dashboard.css'
import './App.css'
import './styles/app-redesign.css'

const SettingsManagement = lazy(
  () => import('./features/settings/SettingsManagement'),
)

type DashboardLoadState =
  | { status: 'loading' }
  | { status: 'ready'; summary: DashboardSummary }
  | { status: 'error'; message: string }

function hasAnyPermission(user: AuthenticatedUser, keys: string[]): boolean {
  if (user.roles.some((r) => r.key === 'admin')) return true
  return keys.some((k) => user.permissions.includes(k))
}

function getAllowedNavigation(user: AuthenticatedUser): {
  navigation: NavItem[]
  allowedPages: Set<string>
  canManageSettings: boolean
} {
  const nav: NavItem[] = [{ label: 'Dashboard', icon: 'dashboard' }]
  const isEmployeeOnly =
    user.roles.length > 0 &&
    user.roles.every((r) => r.key === 'employee')
  if (hasAnyPermission(user, ['students.view'])) {
    nav.push({ label: 'Students', icon: 'students' })
  }
  if (!isEmployeeOnly && hasAnyPermission(user, ['leads.view'])) {
    nav.push({ label: 'Leads & Enquiries', icon: 'leads' })
  }
  if (hasAnyPermission(user, ['applications.view'])) {
    nav.push({ label: 'Applications', icon: 'applications' })
  }
  if (hasAnyPermission(user, ['documents.view'])) {
    nav.push({ label: 'Documents', icon: 'documents' })
  }
  if (hasAnyPermission(user, ['tasks.view'])) {
    nav.push({ label: 'Tasks & Follow-ups', icon: 'tasks' })
  }
  if (hasAnyPermission(user, ['employees.view'])) {
    nav.push({ label: 'Employees', icon: 'employees' })
  }
  if (hasAnyPermission(user, ['reports.view.all', 'reports.view.team'])) {
    nav.push({ label: 'Reports', icon: 'reports' })
  }
  const canManageSettings = hasAnyPermission(user, [
    'settings.org.manage',
    'settings.options.manage',
    'settings.fields.manage',
  ])
  if (canManageSettings) {
    nav.push({ label: 'Settings', icon: 'settings' })
  }
  const allowedPages = new Set(nav.map((item) => item.label))
  // Settings is always reachable from the profile menu for personal preferences.
  allowedPages.add('Settings')
  return { navigation: nav, allowedPages, canManageSettings }
}

function toStatistic(
  label: string,
  icon: Statistic['icon'],
  metric: DashboardMetric,
  connectedNote: string,
  unavailableNote: string,
): Statistic {
  return {
    label,
    icon,
    availability:
      metric.status === 'available'
        ? 'available'
        : metric.status === 'not_connected'
          ? 'not-connected'
          : 'no-access',
    value:
      metric.status === 'available'
        ? String(metric.value)
        : metric.status === 'not_connected'
          ? 'Not connected'
          : 'No access',
    note:
      metric.status === 'available'
        ? connectedNote
        : metric.status === 'not_connected'
          ? unavailableNote
          : 'Your account does not have permission to view this metric.',
  }
}

function DashboardHome({
  summary,
  allowedPages,
  user,
  onNavigate,
  onOpenRecord,
  onRefresh,
}: {
  summary: DashboardSummary
  allowedPages: Set<string>
  user: AuthenticatedUser
  onNavigate: (page: string) => void
  onOpenRecord: (page: SearchPage, id: string) => void
  onRefresh: () => void
}) {
  const [createOpen, setCreateOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const isAdmin = user.roles.some((r) => r.key === 'admin')
  const isManager = user.roles.some((r) => r.key === 'manager')
  const isEmployeeOnly =
    user.roles.length > 0 && user.roles.every((r) => r.key === 'employee')
  const scopeSubtitle = isAdmin
    ? 'Showing the whole organisation.'
    : isManager
      ? 'Showing your team’s records.'
      : 'Showing the records assigned to you.'

  const statistics = [
    {
      page: 'Students',
      statistic: toStatistic(
        'Total Students',
        'students',
        summary.metrics.totalStudents,
        'Active student records in your scope',
        'Student data is unavailable.',
      ),
    },
    {
      page: 'Applications',
      statistic: toStatistic(
        'Active Applications',
        'applications',
        summary.metrics.activeApplications,
        'Applications currently in progress',
        'Application data is unavailable.',
      ),
    },
    ...(!isEmployeeOnly
      ? [
          {
            page: 'Leads & Enquiries',
            statistic: toStatistic(
              'New Enquiries',
              'enquiries',
              summary.metrics.newEnquiries,
              'New enquiries in your scope',
              'Enquiry data is unavailable.',
            ),
          },
        ]
      : []),
    {
      page: 'Applications',
      statistic: toStatistic(
        'Visa Approved',
        'visa',
        summary.metrics.visaApproved,
        'Approved visas in your scope',
        'Visa data is unavailable.',
      ),
    },
  ]

  const workspaceOptions = [
    { value: 'Students', label: 'Students', description: 'Profiles and study plans' },
    { value: 'Leads & Enquiries', label: 'Leads & Enquiries', description: 'Pipeline and follow-ups' },
    { value: 'Applications', label: 'Applications', description: 'Admission workflow' },
    { value: 'Documents', label: 'Documents', description: 'Student document records' },
    { value: 'Tasks & Follow-ups', label: 'Tasks & Follow-ups', description: 'Team planning' },
    { value: 'Employees', label: 'Employees', description: 'Directory and permissions' },
    { value: 'Reports', label: 'Reports', description: 'Analytics and workload' },
  ].filter((opt) => allowedPages.has(opt.value))

  const quickCreateOptions = [
    { value: 'Students', label: 'Student workspace', description: 'Open the student directory' },
    { value: 'Leads & Enquiries', label: 'Enquiry workspace', description: 'Open the enquiry pipeline' },
    { value: 'Applications', label: 'Application workspace', description: 'Open the application register' },
    { value: 'Tasks & Follow-ups', label: 'Task workspace', description: 'Open task planning' },
  ].filter((opt) => allowedPages.has(opt.value))

  const greeting = useMemo(() => getSessionGreeting(), [])

  return (
    <div className="pel-dashboard">
      <section aria-labelledby="page-title" className="pel-dashboard-header">
        <div>
          <p className="pel-dashboard-eyebrow">ORGANIZATION OVERVIEW</p>
          <h1 id="page-title">{greeting}</h1>
          <p>{scopeSubtitle}</p>
        </div>
        <div className="pel-dashboard-header-actions">
          {workspaceOptions.length > 0 && (
            <SearchableSelect
              label="Jump to workspace"
              onChange={onNavigate}
              options={workspaceOptions}
              placeholder="Jump to workspace"
            />
          )}
          <button
            className="pel-secondary-action"
            onClick={onRefresh}
            type="button"
          >
            Refresh
          </button>
          {quickCreateOptions.length > 0 && (
            <button
              className="pel-primary-action"
              onClick={() => setCreateOpen(true)}
              type="button"
            >
              <span aria-hidden="true">+</span> Quick navigation
            </button>
          )}
        </div>
      </section>

      <section aria-label="Key statistics" className="pel-kpi-grid">
        {statistics.map(({ page, statistic }) => (
          <StatCard
            key={statistic.label}
            onClick={() => {
              if (allowedPages.has(page)) onNavigate(page)
            }}
            statistic={statistic}
          />
        ))}
      </section>

      <section className="pel-dashboard-grid">
        <DashboardSnapshot onNavigate={onNavigate} summary={summary} />
        <div className="pel-dashboard-side-stack">
          <section className="pel-quick-actions">
            <div>
              <p className="pel-panel-eyebrow">SHORTCUTS</p>
              <h2>Quick actions</h2>
            </div>
            {allowedPages.has('Students') && (
              <button onClick={() => onNavigate('Students')} type="button">
                <span>Manage students</span><b>→</b>
              </button>
            )}
            {allowedPages.has('Leads & Enquiries') && (
              <button onClick={() => onNavigate('Leads & Enquiries')} type="button">
                <span>Review enquiries</span><b>→</b>
              </button>
            )}
            {allowedPages.has('Tasks & Follow-ups') && (
              <button onClick={() => onNavigate('Tasks & Follow-ups')} type="button">
                <span>Open task queue</span><b>→</b>
              </button>
            )}
            <button onClick={() => setDrawerOpen(true)} type="button">
              <span>Workspace summary</span><b>→</b>
            </button>
          </section>
          <ActivityFeed
            activities={summary.recentActivity.activities}
            status={summary.recentActivity.status}
            onViewReports={() => {
              if (allowedPages.has('Reports')) onNavigate('Reports')
            }}
            onViewTasks={() => {
              if (allowedPages.has('Tasks & Follow-ups')) onNavigate('Tasks & Follow-ups')
            }}
          />
        </div>
      </section>

      <section className="pel-dashboard-bottom-grid">
        <ApplicationOverview
          deadlines={summary.upcomingDeadlines}
          onOpenApplications={() => {
            if (allowedPages.has('Applications')) onNavigate('Applications')
          }}
          overview={summary.applicationOverview}
        />
        <section aria-labelledby="tasks-due-title" className="panel tasks-due-panel">
          <div className="panel-heading">
            <div>
              <h2 id="tasks-due-title">Tasks due</h2>
              <p>
                {summary.tasksDue.status === 'not_authorized'
                  ? 'You do not have access to tasks'
                  : `${summary.tasksDue.overdueCount} overdue · ${summary.tasksDue.todayCount} due today`}
              </p>
            </div>
            {allowedPages.has('Tasks & Follow-ups') && (
              <button
                className="pel-text-action"
                onClick={() => onNavigate('Tasks & Follow-ups')}
                type="button"
              >
                Open tasks <span aria-hidden="true">→</span>
              </button>
            )}
          </div>
          {summary.tasksDue.status === 'not_authorized' ? (
            <div className="pel-empty-state">
              <strong>Access restricted</strong>
              <p>Your account cannot view tasks.</p>
            </div>
          ) : summary.tasksDue.items.length === 0 ? (
            <div className="pel-empty-state">
              <strong>You’re all caught up.</strong>
              <p>No overdue or due-today tasks right now.</p>
            </div>
          ) : (
            <ul className="pel-due-task-list">
              {summary.tasksDue.items.map((task) => (
                <li
                  className={task.isOverdue ? 'is-overdue' : ''}
                  key={task.id}
                >
                  <div>
                    <strong>{task.title}</strong>
                    <span>
                      {task.category}
                      {task.linkedLabel ? ` · ${task.linkedLabel}` : ''}
                    </span>
                  </div>
                  <span className={`pel-due-tag${task.isOverdue ? ' overdue' : ''}`}>
                    {task.isOverdue ? 'Overdue' : 'Today'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </section>

      <WorkspaceQuickPanel
        allowedPages={allowedPages}
        onOpenRecord={onOpenRecord}
      />

      {createOpen && (
        <UiModal
          ariaLabelledBy="quick-create-title"
          onClose={() => setCreateOpen(false)}
          size="sm"
        >
          <div className="pel-modal-header">
            <div>
              <p className="pel-panel-eyebrow">QUICK NAVIGATION</p>
              <h2 id="quick-create-title">Choose a workspace</h2>
              <p>Select the module where you want to continue.</p>
            </div>
            <button
              aria-label="Close quick navigation"
              className="pel-icon-button"
              onClick={() => setCreateOpen(false)}
              type="button"
            >
              ×
            </button>
          </div>
          <div className="pel-modal-options">
            {quickCreateOptions.map((option) => (
              <button
                key={option.value}
                onClick={() => {
                  setCreateOpen(false)
                  onNavigate(option.value)
                }}
                type="button"
              >
                <strong>{option.label}</strong>
                <span>{option.description}</span>
                <b aria-hidden="true">→</b>
              </button>
            ))}
          </div>
        </UiModal>
      )}

      {drawerOpen && (
        <Drawer
          description="Current API-visible values for this organization."
          onClose={() => setDrawerOpen(false)}
          title="Workspace summary"
        >
          <div className="pel-drawer-metrics">
            {statistics.map(({ statistic }) => (
              <div key={statistic.label}>
                <span>{statistic.label}</span>
                <strong>{statistic.value}</strong>
                <p>{statistic.note}</p>
              </div>
            ))}
          </div>
          {allowedPages.has('Reports') && (
            <button
              className="pel-primary-action pel-drawer-action"
              onClick={() => {
                setDrawerOpen(false)
                onNavigate('Reports')
              }}
              type="button"
            >
              Open reports
            </button>
          )}
        </Drawer>
      )}

      <footer className="pel-dashboard-footer">
        <span>Pak Euro Links Management System</span>
        <span>Internal use only</span>
      </footer>
    </div>
  )
}

function DashboardApp({
  user,
  onLogout,
}: {
  user: AuthenticatedUser
  onLogout: (message?: string) => void
}) {
  const { warningSecondsLeft, staySignedIn } = useSessionSecurity(
    true,
    (reason) => {
      onLogout(
        reason === 'absolute'
          ? 'Your 12-hour session has ended. Please sign in again.'
          : 'You were signed out after 30 minutes of inactivity. Please sign in again.',
      )
    },
  )
  const { companyName, orgProfile, preferences, payload } = useWorkspaceSettings()
  const { navigation, allowedPages, canManageSettings } = useMemo(
    () => getAllowedNavigation(user),
    [user],
  )
  const [activePage, setActivePage] = useState<string>('Dashboard')
  const appliedInitialHomeRef = useRef(false)
  const [search, setSearch] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem('pel-sidebar-collapsed') === 'true'
    } catch {
      return false
    }
  })
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const [recordToOpen, setRecordToOpen] = useState<{
    page: SearchPage
    id: string
    token: number
  } | null>(null)
  const [dashboardState, setDashboardState] = useState<DashboardLoadState>({
    status: 'loading',
  })

  // Apply user's persisted default home page once after GET /settings loads.
  useEffect(() => {
    if (!payload || appliedInitialHomeRef.current) return
    appliedInitialHomeRef.current = true
    const preferred = preferences.defaultHomePage
    if (preferred && preferred !== 'Dashboard' && allowedPages.has(preferred)) {
      void Promise.resolve().then(() => setActivePage(preferred))
    }
  }, [payload, preferences.defaultHomePage, allowedPages])

  const canCreateStudents = hasAnyPermission(user, ['students.create', 'students.manage'])
  const canUpdateStudents = hasAnyPermission(user, ['students.manage'])

  const refreshDashboardData = useCallback(async (announce: boolean) => {
    setDashboardState({ status: 'loading' })
    try {
      const summary = await apiClient.getDashboardSummary()
      setDashboardState({ status: 'ready', summary })
      if (announce) {
        setToast({
          id: Date.now(),
          message: 'Dashboard data refreshed.',
          tone: 'success',
        })
      }
    } catch (error) {
      setDashboardState({
        status: 'error',
        message:
          error instanceof ApiError
            ? error.message
            : 'Dashboard data could not be loaded. Please try again.',
      })
      if (announce) {
        setToast({
          id: Date.now(),
          message: 'Dashboard refresh failed. Please try again.',
          tone: 'error',
        })
      }
    }
  }, [])

  useEffect(() => {
    if (activePage === 'Dashboard') {
      void Promise.resolve().then(() => refreshDashboardData(false))
    }
  }, [activePage, refreshDashboardData])

  const navigate = useCallback(
    (page: string) => {
      const target = allowedPages.has(page) ? page : 'Dashboard'
      setActivePage(target)
      setSearch('')
      setRecordToOpen(null)
      setSidebarOpen(false)
    },
    [allowedPages],
  )

  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
        canManageSettings={canManageSettings}
        companyLogoDataUrl={orgProfile.logoDataUrl}
        companyName={companyName}
        isCollapsed={sidebarCollapsed}
        isOpen={sidebarOpen}
        navigation={navigation}
        onClose={() => setSidebarOpen(false)}
        onNavigate={navigate}
        onToggleCollapse={() => {
          setSidebarCollapsed((collapsed) => {
            const next = !collapsed
            try {
              window.localStorage.setItem('pel-sidebar-collapsed', String(next))
            } catch {
              // The collapse state remains available for this session.
            }
            return next
          })
        }}
      />
      {sidebarOpen && (
        <button
          aria-label="Close navigation menu"
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          type="button"
        />
      )}

      <div className={`main-area${sidebarCollapsed ? ' main-area-collapsed' : ''}`}>
        <TopBar
          onMenuClick={() => setSidebarOpen(true)}
          onSettingsClick={() => navigate('Settings')}
          onSearch={setSearch}
          onOpenRecord={(page, id) => {
            if (!allowedPages.has(page)) return
            setActivePage(page)
            setSearch('')
            setRecordToOpen({ page, id, token: Date.now() })
            setSidebarOpen(false)
          }}
          onLogout={onLogout}
          profileName={`${user.firstName} ${user.lastName}`}
          profilePhotoDataUrl={null}
          profileSubtitle={
            user.roles.map((role) => role.name).join(', ') || user.email
          }
          search={search}
        />
        <main className="dashboard-content">
          {activePage === 'Applications' && allowedPages.has('Applications') ? (
            <ApplicationManagement
              key={recordToOpen?.page === 'Applications' ? recordToOpen.token : 'applications'}
              onSearchQueryChange={setSearch}
              searchQuery={search}
              recordToOpen={recordToOpen?.page === 'Applications' ? recordToOpen : null}
            />
          ) : activePage === 'Students' && allowedPages.has('Students') ? (
            <StudentManagement
              canCreate={canCreateStudents}
              canUpdate={canUpdateStudents}
              key={recordToOpen?.page === 'Students' ? recordToOpen.token : 'students'}
              onSearchQueryChange={setSearch}
              searchQuery={search}
              recordToOpen={recordToOpen?.page === 'Students' ? recordToOpen : null}
            />
          ) : activePage === 'Leads & Enquiries' && allowedPages.has('Leads & Enquiries') ? (
            <LeadsEnquiries
              key={recordToOpen?.page === 'Leads & Enquiries' ? recordToOpen.token : 'leads'}
              onSearchQueryChange={setSearch}
              searchQuery={search}
              recordToOpen={recordToOpen?.page === 'Leads & Enquiries' ? recordToOpen : null}
            />
          ) : activePage === 'Documents' && allowedPages.has('Documents') ? (
            <DocumentManagement
              key={recordToOpen?.page === 'Documents' ? recordToOpen.token : 'documents'}
              onSearchQueryChange={setSearch}
              searchQuery={search}
              recordToOpen={recordToOpen?.page === 'Documents' ? recordToOpen : null}
            />
          ) : activePage === 'Tasks & Follow-ups' && allowedPages.has('Tasks & Follow-ups') ? (
            <TaskManagement
              key={recordToOpen?.page === 'Tasks & Follow-ups' ? recordToOpen.token : 'tasks'}
              onSearchQueryChange={setSearch}
              searchQuery={search}
              recordToOpen={recordToOpen?.page === 'Tasks & Follow-ups' ? recordToOpen : null}
            />
          ) : activePage === 'Employees' && allowedPages.has('Employees') ? (
            <EmployeeManagement
              key={recordToOpen?.page === 'Employees' ? recordToOpen.token : 'employees'}
              onSearchQueryChange={setSearch}
              searchQuery={search}
              recordToOpen={recordToOpen?.page === 'Employees' ? recordToOpen : null}
            />
          ) : activePage === 'Reports' && allowedPages.has('Reports') ? (
            <ReportsAnalytics />
          ) : activePage === 'Settings' ? (
            <Suspense fallback={<div className="settings-loading">Loading settings…</div>}>
              <SettingsManagement />
            </Suspense>
          ) : (
            <>
              {dashboardState.status === 'loading' ? (
                <section aria-live="polite" className="dashboard-state">
                  Loading dashboard data…
                </section>
              ) : dashboardState.status === 'error' ? (
                <section aria-labelledby="dashboard-error-title" className="dashboard-state">
                  <h1 id="dashboard-error-title">Dashboard unavailable</h1>
                  <p role="alert">{dashboardState.message}</p>
                  <button onClick={() => void refreshDashboardData(true)} type="button">
                    Try again
                  </button>
                </section>
              ) : (
                <DashboardHome
                  allowedPages={allowedPages}
                  onNavigate={navigate}
                  onOpenRecord={(page, id) => {
                    if (!allowedPages.has(page)) return
                    setActivePage(page)
                    setSearch('')
                    setRecordToOpen({ page, id, token: Date.now() })
                    setSidebarOpen(false)
                  }}
                  onRefresh={() => void refreshDashboardData(true)}
                  summary={dashboardState.summary}
                  user={user}
                />
              )}
            </>
          )}
        </main>
      </div>
      <ToastStack
        onDismiss={() => setToast(null)}
        toasts={toast ? [toast] : []}
      />
      {warningSecondsLeft !== null && (
        <UiModal
          ariaLabelledBy="session-warning-title"
          onClose={staySignedIn}
          size="sm"
        >
          <div className="pel-modal-header">
            <div>
              <p className="pel-panel-eyebrow">SESSION EXPIRING</p>
              <h2 id="session-warning-title">Still working?</h2>
              <p>
                You will be signed out due to inactivity in{' '}
                <strong>
                  {Math.floor(warningSecondsLeft / 60)}:
                  {String(warningSecondsLeft % 60).padStart(2, '0')}
                </strong>
                .
              </p>
            </div>
          </div>
          <div className="pel-modal-actions">
            <button
              className="pel-secondary-action"
              onClick={() => onLogout('You signed out.')}
              type="button"
            >
              Sign out
            </button>
            <button
              className="pel-primary-action"
              onClick={staySignedIn}
              type="button"
            >
              Stay signed in
            </button>
          </div>
        </UiModal>
      )}
    </div>
  )
}

function App() {
  const { state, logout, retrySession } = useAuth()

  if (state.status === 'loading') {
    return (
      <main aria-live="polite" className="auth-page">
        <p className="auth-footnote">Checking your session…</p>
      </main>
    )
  }

  if (state.status === 'unavailable') {
    return (
      <main className="auth-page">
        <section className="auth-unavailable">
          <h1>Unable to verify your session</h1>
          <p role="alert">{state.error}</p>
          <div className="auth-unavailable-actions">
            <button onClick={() => void retrySession()} type="button">
              Try again
            </button>
            <button onClick={() => void logout()} type="button">
              Sign out
            </button>
          </div>
        </section>
      </main>
    )
  }

  if (state.status === 'unauthenticated') {
    return <LoginPage />
  }

  return (
    <DashboardApp
      user={state.user}
      onLogout={(message) => void logout(message)}
    />
  )
}

export default App