import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiClient, ApiError, type AuthenticatedUser } from './api/apiClient'
import { useAuth } from './auth/AuthContext'
import { getSessionGreeting } from './auth/dashboardGreeting'
import {
  getAllowedNavigation,
  hasAnyPermission,
  normalizePageName,
  PAGE_LABELS,
} from './auth/navigation'
import { useSessionSecurity } from './auth/useSessionSecurity'
import LoginPage from './auth/LoginPage'
import ActivityFeed from './components/ActivityFeed'
import { ApplicationStatusCard } from './components/ApplicationOverview'
import EmployeeDashboard from './components/EmployeeDashboard'
import Sidebar from './components/Sidebar'
import StatCard from './components/StatCard'
import TopBar from './components/TopBar'
import ToastStack, { type ToastMessage } from './components/Toast'
import { WorkspaceQuickPanel } from './components/WorkspaceBar'
import { UiModal } from './components/ui/Ui'
import ApplicationManagement from './features/applications/ApplicationManagement'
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

const EMPTY_DASHBOARD_SUMMARY: DashboardSummary = {
  metrics: {
    totalStudents: { status: 'not_connected', value: null },
    activeApplications: { status: 'not_connected', value: null },
    newEnquiries: { status: 'not_connected', value: null },
    visaApproved: { status: 'not_connected', value: null },
  },
  applicationOverview: {
    status: 'available',
    total: 0,
    breakdown: [],
  },
  upcomingDeadlines: {
    status: 'available',
    items: [],
  },
  tasksDue: {
    status: 'available',
    overdueCount: 0,
    todayCount: 0,
    items: [],
  },
  recentActivity: {
    status: 'available',
    activities: [],
  },
}

type DashboardLoadState = {
  summary: DashboardSummary | null
  isRefreshing: boolean
  error: string | null
}

function toStatistic(
  label: string,
  icon: Statistic['icon'],
  metric: DashboardMetric,
  isInitialLoading: boolean,
  connectedNote: string,
  unavailableNote: string,
): Statistic {
  if (isInitialLoading) {
    return {
      label,
      icon,
      availability: 'available',
      value: '—',
      note: 'Updating…',
    }
  }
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
  dashboardState,
  allowedPages,
  user,
  greetingName,
  onNavigate,
  onOpenRecord,
  onRefresh,
}: {
  dashboardState: DashboardLoadState
  allowedPages: Set<string>
  user: AuthenticatedUser
  greetingName: string
  onNavigate: (page: string) => void
  onOpenRecord: (page: SearchPage, id: string) => void
  onRefresh: () => void
}) {
  const isEmployeeOnly =
    user.roles.length > 0 && user.roles.every((r) => r.key === 'employee')
  const isManager = user.roles.some((r) => r.key === 'manager')
  const isInitialLoading = dashboardState.summary === null && dashboardState.isRefreshing
  const summary = dashboardState.summary ?? EMPTY_DASHBOARD_SUMMARY

  const greeting = useMemo(() => getSessionGreeting(greetingName), [greetingName])

  if (isEmployeeOnly) {
    return (
      <EmployeeDashboard
        allowedPages={allowedPages}
        currentUserId={user.id}
        dashboardError={dashboardState.error}
        greetingName={greetingName}
        isRefreshing={dashboardState.isRefreshing}
        onNavigate={onNavigate}
        onOpenRecord={onOpenRecord}
        onRefresh={onRefresh}
        summary={dashboardState.summary}
      />
    )
  }

  const subtitle = isManager
    ? 'Your team’s enquiries, students, applications, and follow-ups at a glance.'
    : 'Enquiries, students, applications, and team activity — all in one spot.'

  const statistics = [
    {
      page: PAGE_LABELS.students,
      statistic: toStatistic(
        'Total Students',
        'students',
        summary.metrics.totalStudents,
        isInitialLoading,
        'Active student records',
        'Student data is unavailable.',
      ),
    },
    {
      page: PAGE_LABELS.applications,
      statistic: toStatistic(
        'Active Applications',
        'applications',
        summary.metrics.activeApplications,
        isInitialLoading,
        'Applications in progress',
        'Application data is unavailable.',
      ),
    },
    ...(allowedPages.has(PAGE_LABELS.enquiries)
      ? [
          {
            page: PAGE_LABELS.enquiries,
            statistic: toStatistic(
              'New Enquiries',
              'enquiries',
              summary.metrics.newEnquiries,
              isInitialLoading,
              'Waiting for a first reply',
              'Enquiry data is unavailable.',
            ),
          },
        ]
      : []),
    {
      page: PAGE_LABELS.applications,
      statistic: toStatistic(
        'Visa Approved',
        'visa',
        summary.metrics.visaApproved,
        isInitialLoading,
        'Approved student visas',
        'Visa data is unavailable.',
      ),
    },
  ]

  return (
    <div className="pel-dashboard">
      <section aria-labelledby="page-title" className="pel-dashboard-header">
        <div>
          <h1 id="page-title">{greeting}</h1>
          <p>{subtitle}</p>
        </div>
        <div className="pel-dashboard-header-actions">
          <button
            className="pel-secondary-action"
            disabled={dashboardState.isRefreshing}
            onClick={onRefresh}
            type="button"
          >
            {dashboardState.isRefreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </section>

      {dashboardState.error && (
        <div
          className="pel-inline-alert is-error"
          role="alert"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}
        >
          <span>{dashboardState.error}</span>
          <button className="pel-secondary-action" onClick={onRefresh} type="button">
            Try again
          </button>
        </div>
      )}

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

      <section className="pel-overview-single-grid">
        <ApplicationStatusCard
          onOpenApplications={() => {
            if (allowedPages.has(PAGE_LABELS.applications)) onNavigate(PAGE_LABELS.applications)
          }}
          overview={summary.applicationOverview}
        />
      </section>

      <section className="pel-overview-secondary-grid">
        <section aria-labelledby="tasks-due-title" className="panel tasks-due-panel">
          <div className="panel-heading">
            <div>
              <h2 id="tasks-due-title">Follow-ups and tasks due</h2>
              <p>
                {summary.tasksDue.status === 'not_authorized'
                  ? 'You do not have access to tasks'
                  : isInitialLoading
                    ? 'Checking upcoming tasks…'
                    : `${summary.tasksDue.overdueCount} overdue · ${summary.tasksDue.todayCount} due today`}
              </p>
            </div>
            {allowedPages.has(PAGE_LABELS.tasks) && (
              <button
                className="pel-text-action"
                onClick={() => onNavigate(PAGE_LABELS.tasks)}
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
              <strong>{isInitialLoading ? 'Loading tasks…' : 'You’re all caught up.'}</strong>
              <p>{isInitialLoading ? 'Please wait a moment.' : 'No overdue or due-today tasks right now.'}</p>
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
                  <span className={`pel-tone-badge ${task.isOverdue ? 'tone-bad' : 'tone-warn'}`}>
                    {task.isOverdue ? 'Overdue' : 'Today'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <ActivityFeed
          activities={summary.recentActivity.activities}
          allowedPages={allowedPages}
          onOpenRecord={onOpenRecord}
          status={summary.recentActivity.status}
        />
      </section>

      <WorkspaceQuickPanel
        allowedPages={allowedPages}
        onOpenRecord={onOpenRecord}
      />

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
  onLogout: (message?: string, options?: { skipServerRevoke?: boolean }) => void
}) {
  const { warningSecondsLeft, isKeepingAlive, keepAliveError, staySignedIn } =
    useSessionSecurity(
      true,
      (reason) => {
        onLogout(
          reason === 'absolute'
            ? 'Your 12-hour session has ended. Please sign in again.'
            : 'You were signed out after 30 minutes of inactivity. Please sign in again.',
        )
      },
      (message) => {
        onLogout(message ?? 'Your session ended. Please sign in again.', {
          skipServerRevoke: true,
        })
      },
    )
  const { companyName, orgProfile, preferences, payload } = useWorkspaceSettings()
  const { navigation, allowedPages } = useMemo(
    () => getAllowedNavigation(user),
    [user],
  )
  const [activePage, setActivePage] = useState<string>(PAGE_LABELS.dashboard)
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
    initialTab?: 'personal' | 'docs'
  } | null>(null)
  const [dashboardState, setDashboardState] = useState<DashboardLoadState>({
    summary: null,
    isRefreshing: false,
    error: null,
  })

  // Apply user's persisted default home page once after GET /settings loads.
  useEffect(() => {
    if (!payload || appliedInitialHomeRef.current) return
    appliedInitialHomeRef.current = true
    const preferred = normalizePageName(preferences.defaultHomePage)
    if (preferred && preferred !== PAGE_LABELS.dashboard && allowedPages.has(preferred)) {
      void Promise.resolve().then(() => setActivePage(preferred))
    }
  }, [payload, preferences.defaultHomePage, allowedPages])

  const canCreateStudents = hasAnyPermission(user, ['students.create', 'students.manage'])
  const canUpdateStudents = hasAnyPermission(user, ['students.manage'])

  const refreshDashboardData = useCallback(async (announce: boolean) => {
    setDashboardState((prev) => ({
      ...prev,
      isRefreshing: true,
      error: null,
    }))
    try {
      const summary = await apiClient.getDashboardSummary()
      setDashboardState({ summary, isRefreshing: false, error: null })
      if (announce) {
        setToast({
          id: Date.now(),
          message: 'Dashboard data refreshed.',
          tone: 'success',
        })
      }
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : 'Dashboard data could not be loaded. Please try again.'
      setDashboardState((prev) => ({
        summary: prev.summary,
        isRefreshing: false,
        error: message,
      }))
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
    if (activePage === PAGE_LABELS.dashboard) {
      void Promise.resolve().then(() => refreshDashboardData(false))
    }
  }, [activePage, refreshDashboardData])

  const navigate = useCallback(
    (page: string) => {
      const normalized = normalizePageName(page)
      const target = allowedPages.has(normalized) ? normalized : PAGE_LABELS.dashboard
      setActivePage(target)
      setSearch('')
      setRecordToOpen(null)
      setSidebarOpen(false)
    },
    [allowedPages],
  )

  const handleOpenRecord = useCallback(
    (page: SearchPage, id: string) => {
      if (page === 'Documents') {
        if (!allowedPages.has(PAGE_LABELS.students)) return
        void apiClient
          .getDocument(id)
          .then((doc) => {
            setActivePage(PAGE_LABELS.students)
            setSearch('')
            setRecordToOpen({
              page: 'Students',
              id: doc.student.id,
              token: Date.now(),
              initialTab: 'docs',
            })
            setSidebarOpen(false)
          })
          .catch((err) => {
            setToast({
              id: Date.now(),
              message: err instanceof Error ? err.message : 'Could not open that document’s student profile.',
              tone: 'error',
            })
          })
        return
      }
      if (!allowedPages.has(page)) return
      setActivePage(page)
      setSearch('')
      setRecordToOpen({ page, id, token: Date.now() })
      setSidebarOpen(false)
    },
    [allowedPages],
  )

  const profileDisplayName =
    preferences.displayName.trim() || `${user.firstName} ${user.lastName}`.trim()
  const greetingName =
    preferences.displayName.trim().split(/\s+/)[0] || user.firstName

  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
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
          onSettingsClick={() => navigate(PAGE_LABELS.settings)}
          onSearch={setSearch}
          onOpenRecord={handleOpenRecord}
          onLogout={onLogout}
          profileName={profileDisplayName}
          profilePhotoDataUrl={preferences.profilePhotoDataUrl}
          profileSubtitle={
            user.roles.map((role) => role.name).join(', ') || user.email
          }
          search={search}
        />
        <main className="dashboard-content">
          {activePage === PAGE_LABELS.applications && allowedPages.has(PAGE_LABELS.applications) ? (
            <ApplicationManagement
              key={recordToOpen?.page === 'Applications' ? recordToOpen.token : 'applications'}
              onSearchQueryChange={setSearch}
              searchQuery={search}
              recordToOpen={recordToOpen?.page === 'Applications' ? recordToOpen : null}
            />
          ) : activePage === PAGE_LABELS.students && allowedPages.has(PAGE_LABELS.students) ? (
            <StudentManagement
              canCreate={canCreateStudents}
              canUpdate={canUpdateStudents}
              key={recordToOpen?.page === 'Students' ? recordToOpen.token : 'students'}
              onOpenRecord={handleOpenRecord}
              onSearchQueryChange={setSearch}
              searchQuery={search}
              recordToOpen={recordToOpen?.page === 'Students' ? recordToOpen : null}
            />
          ) : activePage === PAGE_LABELS.enquiries && allowedPages.has(PAGE_LABELS.enquiries) ? (
            <LeadsEnquiries
              key={recordToOpen?.page === 'Enquiries' ? recordToOpen.token : 'enquiries'}
              onSearchQueryChange={setSearch}
              searchQuery={search}
              recordToOpen={recordToOpen?.page === 'Enquiries' ? recordToOpen : null}
            />
          ) : activePage === PAGE_LABELS.tasks && allowedPages.has(PAGE_LABELS.tasks) ? (
            <TaskManagement
              key={recordToOpen?.page === 'My Tasks' ? recordToOpen.token : 'tasks'}
              onSearchQueryChange={setSearch}
              searchQuery={search}
              recordToOpen={recordToOpen?.page === 'My Tasks' ? recordToOpen : null}
            />
          ) : activePage === PAGE_LABELS.team && allowedPages.has(PAGE_LABELS.team) ? (
            <EmployeeManagement
              key={recordToOpen?.page === 'Team' ? recordToOpen.token : 'team'}
              onSearchQueryChange={setSearch}
              searchQuery={search}
              recordToOpen={recordToOpen?.page === 'Team' ? recordToOpen : null}
            />
          ) : activePage === PAGE_LABELS.reports && allowedPages.has(PAGE_LABELS.reports) ? (
            <ReportsAnalytics />
          ) : activePage === PAGE_LABELS.settings ? (
            <Suspense fallback={<div className="settings-loading">Loading settings…</div>}>
              <SettingsManagement />
            </Suspense>
          ) : (
            <DashboardHome
              allowedPages={allowedPages}
              dashboardState={dashboardState}
              greetingName={greetingName}
              onNavigate={navigate}
              onOpenRecord={handleOpenRecord}
              onRefresh={() => void refreshDashboardData(true)}
              user={user}
            />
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
          dismissible={false}
          onClose={() => undefined}
          size="sm"
        >
          <div className="pel-modal-header">
            <div>
              <p className="pel-panel-eyebrow">SESSION EXPIRING</p>
              <h2 id="session-warning-title">Still there?</h2>
              <p>
                You have been inactive for 30 minutes. You will be logged out
                automatically in{' '}
                <strong>
                  {Math.floor(warningSecondsLeft / 60)}:
                  {String(warningSecondsLeft % 60).padStart(2, '0')}
                </strong>
                .
              </p>
              {keepAliveError && (
                <p role="alert" style={{ color: 'var(--bad, #b91c1c)', marginTop: 8 }}>
                  {keepAliveError}
                </p>
              )}
            </div>
          </div>
          <div className="pel-modal-actions">
            <button
              className="pel-secondary-action"
              disabled={isKeepingAlive}
              onClick={() => onLogout('You signed out.')}
              type="button"
            >
              No, log me out
            </button>
            <button
              className="pel-primary-action"
              disabled={isKeepingAlive}
              onClick={() => void staySignedIn()}
              type="button"
            >
              {isKeepingAlive ? 'Continuing…' : 'Yes, continue working'}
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
      onLogout={(message, options) => void logout(message, options)}
    />
  )
}

export default App