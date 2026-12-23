import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { apiClient, ApiError, type AuthenticatedUser } from './api/apiClient'
import { useAuth } from './auth/AuthContext'
import LoginPage from './auth/LoginPage'
import ActivityFeed from './components/ActivityFeed'
import ApplicationOverview from './components/ApplicationOverview'
import DashboardSnapshot from './components/DashboardSnapshot'
import Drawer from './components/Drawer'
import SearchableSelect from './components/SearchableSelect'
import Sidebar from './components/Sidebar'
import StatCard from './components/StatCard'
import TopBar from './components/TopBar'
import ToastStack, { type ToastMessage } from './components/Toast'
import { UiModal } from './components/ui/Ui'
import ApplicationManagement from './features/applications/ApplicationManagement'
import DocumentManagement from './features/documents/DocumentManagement'
import EmployeeManagement from './features/employees/EmployeeManagement'
import LeadsEnquiries from './features/leads/LeadsEnquiries'
import ReportsAnalytics from './features/reports/ReportsAnalytics'
import './styles/pel20-dashboard.css'
const SettingsManagement = lazy(
  () => import('./features/settings/SettingsManagement'),
)
import {
  getInitialHomePage,
  getSystemSettings,
  SETTINGS_UPDATED_EVENT,
} from './features/settings/systemSettingsData'
import StudentManagement from './features/students/StudentManagement'
import TaskManagement from './features/tasks/TaskManagement'
import type { SearchPage } from './features/global-search/globalSearchData'
import type {
  DashboardMetric,
  DashboardSummary,
  Statistic,
} from './data/dashboardData'
import './App.css'
import './styles/app-redesign.css'

type DashboardLoadState =
  | { status: 'loading' }
  | { status: 'ready'; summary: DashboardSummary }
  | { status: 'error'; message: string }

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
  onNavigate,
  onRefresh,
}: {
  summary: DashboardSummary
  onNavigate: (page: string) => void
  onRefresh: () => void
}) {
  const [createOpen, setCreateOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const statistics = [
    {
      page: 'Students',
      statistic: toStatistic(
        'Total Students',
        'students',
        summary.metrics.totalStudents,
        'Students in your organization',
        'Student data is not connected.',
      ),
    },
    {
      page: 'Applications',
      statistic: toStatistic(
        'Active Applications',
        'applications',
        summary.metrics.activeApplications,
        'Applications currently in progress',
        'Application data is not connected.',
      ),
    },
    {
      page: 'Leads & Enquiries',
      statistic: toStatistic(
        'New Enquiries',
        'enquiries',
        summary.metrics.newEnquiries,
        'Student records marked New enquiry',
        'Student enquiry data is not connected.',
      ),
    },
    {
      page: 'Students',
      statistic: toStatistic(
        'Visa Approved',
        'visa',
        summary.metrics.visaApproved,
        'Student records marked Visa approved',
        'Student visa data is not connected.',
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
    { value: 'Reports', label: 'Reports', description: 'Analytics and exports' },
  ]
  const quickCreateOptions = [
    { value: 'Students', label: 'Student workspace', description: 'Open the student directory' },
    { value: 'Leads & Enquiries', label: 'Enquiry workspace', description: 'Open the enquiry pipeline' },
    { value: 'Applications', label: 'Application workspace', description: 'Open the application register' },
    { value: 'Tasks & Follow-ups', label: 'Task workspace', description: 'Open task planning' },
  ]

  return (
    <div className="pel-dashboard">
      <section aria-labelledby="page-title" className="pel-dashboard-header">
        <div>
          <p className="pel-dashboard-eyebrow">ORGANIZATION OVERVIEW</p>
          <h1 id="page-title">Good day, here is your workspace.</h1>
          <p>
            A focused view of the records and actions that need your attention.
          </p>
        </div>
        <div className="pel-dashboard-header-actions">
          <SearchableSelect
            label="Jump to workspace"
            onChange={onNavigate}
            options={workspaceOptions}
            placeholder="Jump to workspace"
          />
          <button
            className="pel-secondary-action"
            onClick={onRefresh}
            type="button"
          >
            Refresh
          </button>
          <button
            className="pel-primary-action"
            onClick={() => setCreateOpen(true)}
            type="button"
          >
            <span aria-hidden="true">+</span> Quick navigation
          </button>
        </div>
      </section>

      <section aria-label="Key statistics" className="pel-kpi-grid">
        {statistics.map(({ page, statistic }) => (
          <StatCard
            key={statistic.label}
            onClick={() => onNavigate(page)}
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
            <button onClick={() => onNavigate('Students')} type="button">
              <span>Manage students</span><b>→</b>
            </button>
            <button onClick={() => onNavigate('Leads & Enquiries')} type="button">
              <span>Review enquiries</span><b>→</b>
            </button>
            <button onClick={() => onNavigate('Tasks & Follow-ups')} type="button">
              <span>Open task queue</span><b>→</b>
            </button>
            <button onClick={() => setDrawerOpen(true)} type="button">
              <span>Workspace summary</span><b>→</b>
            </button>
          </section>
          <ActivityFeed
            activities={summary.recentActivity.activities}
            status={summary.recentActivity.status}
            onViewReports={() => onNavigate('Reports')}
            onViewTasks={() => onNavigate('Tasks & Follow-ups')}
          />
        </div>
      </section>

      <section className="pel-dashboard-bottom-grid">
        <ApplicationOverview onOpenApplications={() => onNavigate('Applications')} />
      </section>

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
  onLogout: () => void
}) {
  const [activePage, setActivePage] = useState<string>(getInitialHomePage)
  const [systemSettings, setSystemSettings] = useState(getSystemSettings)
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

  useEffect(() => {
    const refreshSettings = () => setSystemSettings(getSystemSettings())
    window.addEventListener(SETTINGS_UPDATED_EVENT, refreshSettings)
    window.addEventListener('storage', refreshSettings)
    return () => {
      window.removeEventListener(SETTINGS_UPDATED_EVENT, refreshSettings)
      window.removeEventListener('storage', refreshSettings)
    }
  }, [])

  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
        currentRole={
  user.roles.some((role) => role.name.toLowerCase() === 'admin')
    ? 'Admin'
    : user.roles.some((role) => role.name.toLowerCase() === 'manager')
      ? 'Manager'
      : 'Employee'
}
        isOpen={sidebarOpen}
        companyName={systemSettings.general.companyName}
        companyLogoDataUrl={systemSettings.general.logoDataUrl}
        isCollapsed={sidebarCollapsed}
        onClose={() => setSidebarOpen(false)}
        onNavigate={(page) => {
          setActivePage(page)
          setSearch('')
          setRecordToOpen(null)
          setSidebarOpen(false)
        }}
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
          onSettingsClick={() => {
            setActivePage('Settings')
            setSearch('')
            setSidebarOpen(false)
          }}
          onSearch={setSearch}
          onOpenRecord={(page, id) => {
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
          {activePage === 'Applications' ? (
            <ApplicationManagement
              key={recordToOpen?.page === 'Applications' ? recordToOpen.token : 'applications'}
              onSearchQueryChange={setSearch}
              searchQuery={search}
              recordToOpen={recordToOpen?.page === 'Applications' ? recordToOpen : null}
            />
          ) : activePage === 'Students' ? (
            <StudentManagement
              key={recordToOpen?.page === 'Students' ? recordToOpen.token : 'students'}
              onSearchQueryChange={setSearch}
              searchQuery={search}
              recordToOpen={recordToOpen?.page === 'Students' ? recordToOpen : null}
            />
          ) : activePage === 'Leads & Enquiries' ? (
            <LeadsEnquiries
              key={recordToOpen?.page === 'Leads & Enquiries' ? recordToOpen.token : 'leads'}
              onSearchQueryChange={setSearch}
              searchQuery={search}
              recordToOpen={recordToOpen?.page === 'Leads & Enquiries' ? recordToOpen : null}
            />
          ) : activePage === 'Documents' ? (
            <DocumentManagement
              key={recordToOpen?.page === 'Documents' ? recordToOpen.token : 'documents'}
              onSearchQueryChange={setSearch}
              searchQuery={search}
              recordToOpen={recordToOpen?.page === 'Documents' ? recordToOpen : null}
            />
          ) : activePage === 'Tasks & Follow-ups' ? (
            <TaskManagement
              key={recordToOpen?.page === 'Tasks & Follow-ups' ? recordToOpen.token : 'tasks'}
              onSearchQueryChange={setSearch}
              searchQuery={search}
              recordToOpen={recordToOpen?.page === 'Tasks & Follow-ups' ? recordToOpen : null}
            />
          ) : activePage === 'Employees' ? (
            <EmployeeManagement
              key={recordToOpen?.page === 'Employees' ? recordToOpen.token : 'employees'}
              onSearchQueryChange={setSearch}
              searchQuery={search}
              recordToOpen={recordToOpen?.page === 'Employees' ? recordToOpen : null}
            />
          ) : activePage === 'Reports' ? (
            <ReportsAnalytics searchQuery={search} />
          ) : activePage === 'Settings' ? (
            <Suspense fallback={<div className="settings-loading">Loading settings…</div>}>
             <SettingsManagement
  currentRole={
    user.roles.some((role) => role.name.toLowerCase() === 'admin')
      ? 'Admin'
      : user.roles.some((role) => role.name.toLowerCase() === 'manager')
        ? 'Manager'
        : 'Employee'
  }
/>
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
                  onNavigate={(page) => {
                    setActivePage(page)
                    setSearch('')
                  }}
                  onRefresh={() => void refreshDashboardData(true)}
                  summary={dashboardState.summary}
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
      onLogout={() => void logout()}
    />
  )
}

export default App