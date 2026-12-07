import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import type { AuthenticatedUser } from './api/apiClient'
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
  DEMO_DATA_UPDATED_EVENT,
  getInitialHomePage,
  getSystemSettings,
  SETTINGS_UPDATED_EVENT,
} from './features/settings/systemSettingsData'
import StudentManagement from './features/students/StudentManagement'
import TaskManagement from './features/tasks/TaskManagement'
import { getInitialTaskReminderCount } from './features/tasks/taskData'
import type { SearchPage } from './features/global-search/globalSearchData'
import {
  loadDashboardData,
} from './data/dashboardData'
import './App.css'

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
  const [taskReminderCount, setTaskReminderCount] = useState(getInitialTaskReminderCount)
  const [recordToOpen, setRecordToOpen] = useState<{
    page: SearchPage
    id: string
    token: number
  } | null>(null)
  const [dashboardData, setDashboardData] = useState(loadDashboardData)

  const refreshDashboardData = useCallback(() => {
    setDashboardData(loadDashboardData())
  }, [])

  useEffect(() => {
    const refreshSettings = () => setSystemSettings(getSystemSettings())
    const refreshDemoData = () => {
      setTaskReminderCount(getInitialTaskReminderCount())
      setDashboardData(loadDashboardData())
    }
    window.addEventListener(SETTINGS_UPDATED_EVENT, refreshSettings)
    window.addEventListener('storage', refreshSettings)
    window.addEventListener(DEMO_DATA_UPDATED_EVENT, refreshDemoData)
    return () => {
      window.removeEventListener(SETTINGS_UPDATED_EVENT, refreshSettings)
      window.removeEventListener('storage', refreshSettings)
      window.removeEventListener(DEMO_DATA_UPDATED_EVENT, refreshDemoData)
    }
  }, [])

  const filteredApplications = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return dashboardData.applications

    return dashboardData.applications.filter((application) =>
      [
        application.student,
        application.reference,
        application.destination,
        application.program,
        application.status,
      ]
        .join(' ')
        .toLowerCase()
        .includes(query),
    )
  }, [dashboardData.applications, search])

  const dashboardStatistics = dashboardData.statistics

  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
        isOpen={sidebarOpen}
        companyName={systemSettings.general.companyName}
        companyLogoDataUrl={systemSettings.general.logoDataUrl}
        taskReminderCount={taskReminderCount}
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
              onNewLeadCountChange={refreshDashboardData}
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
              onReminderCountChange={setTaskReminderCount}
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
              <div className="demo-notice">
                <span className="demo-dot" />
                <span>
                  <strong>Sample dashboard</strong>
                  <span className="notice-divider">·</span>
                  All figures and records shown are fictional demo data.
                </span>
              </div>

              <section aria-labelledby="page-title" className="welcome-row">
                <div>
                  <p className="eyebrow">OVERVIEW</p>
                  <h1 id="page-title">{activePage}</h1>
                  <p className="welcome-copy">
                    Here&apos;s what&apos;s happening across your student journey today.
                  </p>
                </div>
                <div className="date-chip">
                  <span className="calendar-mark" aria-hidden="true">
                    <svg viewBox="0 0 20 20">
                      <rect x="3" y="5" width="14" height="12" rx="2" />
                      <path d="M6.5 3v4M13.5 3v4M3 8.5h14" />
                    </svg>
                  </span>
                  <span>Thursday, 19 November 2026</span>
                </div>
              </section>

              <section aria-label="Key statistics" className="stats-grid">
                {dashboardStatistics.map((statistic) => (
                  <StatCard
                    key={statistic.label}
                    statistic={statistic}
                    onClick={() => {
                      if (statistic.icon === 'students') setActivePage('Students')
                      if (statistic.icon === 'applications') setActivePage('Applications')
                      if (statistic.icon === 'enquiries') setActivePage('Leads & Enquiries')
                      if (statistic.icon === 'visa') setActivePage('Students')
                      setSearch('')
                    }}
                  />
                ))}
              </section>

              <section className="insights-grid">
                <ApplicationOverview
                  applications={filteredApplications}
                  onViewAll={() => {
                    setActivePage('Applications')
                    setSearch('')
                  }}
                />
                <ActivityFeed
                  activities={dashboardData.activities}
                  onViewReports={() => {
                    setActivePage('Reports')
                    setSearch('')
                  }}
                  onViewTasks={() => {
                    setActivePage('Tasks & Follow-ups')
                    setSearch('')
                  }}
                />
              </section>

              <footer className="dashboard-footer">
                <span>{systemSettings.general.companyName} Management System</span>
                <span>Internal use only <span className="footer-separator">·</span> Demo environment</span>
              </footer>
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
