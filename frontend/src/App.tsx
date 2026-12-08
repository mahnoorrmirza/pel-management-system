import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { apiClient, ApiError, type AuthenticatedUser } from './api/apiClient'
import { useAuth } from './auth/AuthContext'
import LoginPage from './auth/LoginPage'
import ActivityFeed from './components/ActivityFeed'
import ApplicationOverview from './components/ApplicationOverview'
import Sidebar from './components/Sidebar'
import StatCard from './components/StatCard'
import TopBar from './components/TopBar'
import ApplicationManagement from './features/applications/ApplicationManagement'
import DocumentManagement from './features/documents/DocumentManagement'
import EmployeeManagement from './features/employees/EmployeeManagement'
import LeadsEnquiries from './features/leads/LeadsEnquiries'
import ReportsAnalytics from './features/reports/ReportsAnalytics'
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
  onViewReports,
  onViewTasks,
}: {
  summary: DashboardSummary
  onViewReports: () => void
  onViewTasks: () => void
}) {
  const statistics = [
    toStatistic(
      'Total Students',
      'students',
      summary.metrics.totalStudents,
      'Students in your organization',
      'Student data is not connected.',
    ),
    toStatistic(
      'Active Applications',
      'applications',
      summary.metrics.activeApplications,
      'Applications currently in progress',
      'Application data is not connected.',
    ),
    toStatistic(
      'New Enquiries',
      'enquiries',
      summary.metrics.newEnquiries,
      'Student records marked New enquiry',
      'Student enquiry data is not connected.',
    ),
    toStatistic(
      'Visa Approved',
      'visa',
      summary.metrics.visaApproved,
      'Student records marked Visa approved',
      'Student visa data is not connected.',
    ),
  ]

  return (
    <>
      <section aria-labelledby="page-title" className="welcome-row">
        <div>
          <p className="eyebrow">OVERVIEW</p>
          <h1 id="page-title">Dashboard</h1>
          <p className="welcome-copy">
            Current organization records and connected system activity.
          </p>
        </div>
        <div className="date-chip">
          <span className="calendar-mark" aria-hidden="true">
            <svg viewBox="0 0 20 20">
              <rect x="3" y="5" width="14" height="12" rx="2" />
              <path d="M6.5 3v4M13.5 3v4M3 8.5h14" />
            </svg>
          </span>
          <span>
            {new Intl.DateTimeFormat(undefined, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            }).format(new Date())}
          </span>
        </div>
      </section>

      <section aria-label="Key statistics" className="stats-grid">
        {statistics.map((statistic) => (
          <StatCard key={statistic.label} statistic={statistic} />
        ))}
      </section>

      <section className="insights-grid">
        <ApplicationOverview />
        <ActivityFeed
          activities={summary.recentActivity.activities}
          status={summary.recentActivity.status}
          onViewReports={onViewReports}
          onViewTasks={onViewTasks}
        />
      </section>

      <footer className="dashboard-footer">
        <span>Pak Euro Links Management System</span>
        <span>Internal use only</span>
      </footer>
    </>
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
  const [recordToOpen, setRecordToOpen] = useState<{
    page: SearchPage
    id: string
    token: number
  } | null>(null)
  const [dashboardState, setDashboardState] = useState<DashboardLoadState>({
    status: 'loading',
  })

  const refreshDashboardData = useCallback(async () => {
    setDashboardState({ status: 'loading' })
    try {
      const summary = await apiClient.getDashboardSummary()
      setDashboardState({ status: 'ready', summary })
    } catch (error) {
      setDashboardState({
        status: 'error',
        message:
          error instanceof ApiError
            ? error.message
            : 'Dashboard data could not be loaded. Please try again.',
      })
    }
  }, [])

  useEffect(() => {
    if (activePage === 'Dashboard') {
      void Promise.resolve().then(refreshDashboardData)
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
        isOpen={sidebarOpen}
        companyName={systemSettings.general.companyName}
        companyLogoDataUrl={systemSettings.general.logoDataUrl}
        onClose={() => setSidebarOpen(false)}
        onNavigate={(page) => {
          setActivePage(page)
          setSearch('')
          setRecordToOpen(null)
          setSidebarOpen(false)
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

      <div className="main-area">
        <TopBar
          onMenuClick={() => setSidebarOpen(true)}
          onProfileClick={() => {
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
              <SettingsManagement currentRole="Admin" />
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
                  <button onClick={() => void refreshDashboardData()} type="button">
                    Try again
                  </button>
                </section>
              ) : (
                <DashboardHome
                  summary={dashboardState.summary}
                  onViewReports={() => {
                    setActivePage('Reports')
                    setSearch('')
                  }}
                  onViewTasks={() => {
                    setActivePage('Tasks & Follow-ups')
                    setSearch('')
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>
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

  return <DashboardApp user={state.user} onLogout={() => void logout()} />
}

export default App
