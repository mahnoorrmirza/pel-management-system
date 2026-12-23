import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  apiClient,
  ApiError,
  type AuthenticatedUser,
  type EmployeeApiRecord,
} from '../../api/apiClient'
import { hasAllPermissions, hasAnyPermission, hasPermission, hasRole } from '../../auth/permissions'
import Icon from '../../components/Icon'
import { ThemeToggle } from '../../components/ThemeToggle'
import type { DashboardMetric, DashboardSummary } from '../../data/dashboardData'
import StudentManagement from '../students/StudentManagement'
import './RoleBasedWorkspace.css'

type WorkspacePage =
  | 'Dashboard'
  | 'Students'
  | 'Team'
  | 'Tasks & Follow-ups'
  | 'Profile'

type DashboardLoadState =
  | { status: 'loading' }
  | { status: 'ready'; summary: DashboardSummary }
  | { status: 'error'; message: string }

type TeamLoadState =
  | { status: 'loading' }
  | { status: 'ready'; employees: EmployeeApiRecord[] }
  | { status: 'error'; message: string }

function metricValue(metric: DashboardMetric): string {
  if (metric.status === 'available') return String(metric.value)
  if (metric.status === 'not_connected') return 'Unavailable'
  return 'No access'
}

function getErrorMessage(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : 'The request could not be completed. Please try again.'
}

function roleName(user: AuthenticatedUser): string {
  return user.roles.map((role) => role.name).join(', ') || 'Employee'
}

function RoleBasedWorkspace({
  user,
  onLogout,
}: {
  user: AuthenticatedUser
  onLogout: () => void
}) {
  const isManager = hasRole(user, 'manager')
  const isEmployee = hasRole(user, 'employee')
  const [activePage, setActivePage] = useState<WorkspacePage>('Dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [dashboardState, setDashboardState] = useState<DashboardLoadState>({
    status: 'loading',
  })
  const [teamState, setTeamState] = useState<TeamLoadState>({
    status: 'loading',
  })
  const [passwordMessage, setPasswordMessage] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [isChangingPassword, setIsChangingPassword] = useState(false)

  const canViewStudents = hasPermission(user, 'students.view')
  const canCreateStudents = hasAllPermissions(user, [
    'students.manage',
    'students.create',
  ])
  const canUpdateStudents = hasPermission(user, 'students.manage')
  const canViewTeam = hasAnyPermission(user, [
    'employees.view.all',
    'employees.view.team',
  ])
  const canViewTasks = hasPermission(user, 'tasks.view')

  const navigation = useMemo(
    () =>
      [
        { label: 'Dashboard' as const, icon: 'dashboard' as const },
        ...(canViewStudents
          ? [{ label: 'Students' as const, icon: 'students' as const }]
          : []),
        ...(isManager && canViewTeam
          ? [{ label: 'Team' as const, icon: 'employees' as const }]
          : []),
        ...(canViewTasks
          ? [
              {
                label: 'Tasks & Follow-ups' as const,
                icon: 'tasks' as const,
              },
            ]
          : []),
        { label: 'Profile' as const, icon: 'settings' as const },
      ],
    [canViewStudents, canViewTasks, canViewTeam, isManager],
  )

  useEffect(() => {
    let active = true
    void Promise.resolve().then(async () => {
      try {
        const summary = await apiClient.getDashboardSummary()
        if (active) setDashboardState({ status: 'ready', summary })
      } catch (error) {
        if (active) {
          setDashboardState({
            status: 'error',
            message: getErrorMessage(error),
          })
        }
      }
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!isManager || !canViewTeam) return
    let active = true
    void Promise.resolve().then(async () => {
      try {
        const employees = await apiClient.listEmployees()
        if (active) setTeamState({ status: 'ready', employees })
      } catch (error) {
        if (active) {
          setTeamState({
            status: 'error',
            message: getErrorMessage(error),
          })
        }
      }
    })
    return () => {
      active = false
    }
  }, [canViewTeam, isManager])

  async function handlePasswordChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const currentPassword = String(formData.get('currentPassword') ?? '')
    const newPassword = String(formData.get('newPassword') ?? '')
    const confirmation = String(formData.get('confirmation') ?? '')

    setPasswordMessage('')
    setPasswordError('')
    if (newPassword !== confirmation) {
      setPasswordError('The new password and confirmation must match.')
      return
    }

    setIsChangingPassword(true)
    try {
      await apiClient.changePassword(currentPassword, newPassword)
      setPasswordMessage('Password changed successfully.')
      form.reset()
    } catch (error) {
      setPasswordError(getErrorMessage(error))
    } finally {
      setIsChangingPassword(false)
    }
  }

  const workspaceName = isManager ? 'Manager workspace' : isEmployee ? 'Employee workspace' : 'Workspace'
  const pageTitle =
    activePage === 'Dashboard'
      ? isManager
        ? 'Team overview'
        : 'My work overview'
      : activePage

  return (
    <div className="role-workspace">
      <aside
        aria-label={`${workspaceName} navigation`}
        className={`role-sidebar${sidebarOpen ? ' role-sidebar-open' : ''}`}
      >
        <div className="role-brand">
          <span className="role-brand-mark">PE</span>
          <div>
            <strong>Pak Euro Links</strong>
            <span>{workspaceName}</span>
          </div>
          <button
            aria-label="Close navigation"
            className="role-sidebar-close"
            onClick={() => setSidebarOpen(false)}
            type="button"
          >
            ×
          </button>
        </div>

        <nav className="role-nav">
          {navigation.map((item) => (
            <button
              aria-current={activePage === item.label ? 'page' : undefined}
              className={`role-nav-item${activePage === item.label ? ' role-nav-item-active' : ''}`}
              key={item.label}
              onClick={() => {
                setActivePage(item.label)
                setSidebarOpen(false)
              }}
              type="button"
            >
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="role-sidebar-footer">
          <span>{roleName(user)}</span>
          <button onClick={onLogout} type="button">Sign out</button>
        </div>
      </aside>

      {sidebarOpen && (
        <button
          aria-label="Close navigation menu"
          className="role-sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          type="button"
        />
      )}

      <div className="role-main">
        <header className="role-topbar">
          <button
            aria-label="Open navigation menu"
            className="role-menu-button"
            onClick={() => setSidebarOpen(true)}
            type="button"
          >
            <Icon name="menu" size={20} />
          </button>
          <div>
            <span>{workspaceName}</span>
            <strong>{pageTitle}</strong>
          </div>
          <div className="role-topbar-actions">
            <ThemeToggle />
            <span className="role-user-avatar">
              {user.firstName.charAt(0)}
              {user.lastName.charAt(0)}
            </span>
          </div>
        </header>

        <main className="role-content">
          {activePage === 'Dashboard' && (
            <DashboardPage
              isManager={isManager}
              state={dashboardState}
              teamState={teamState}
              onNavigate={setActivePage}
            />
          )}

          {activePage === 'Students' && canViewStudents && (
            <StudentManagement
              canCreate={canCreateStudents}
              canUpdate={canUpdateStudents}
              onSearchQueryChange={() => undefined}
              searchQuery=""
            />
          )}

          {activePage === 'Team' && isManager && canViewTeam && (
            <TeamPage state={teamState} />
          )}

          {activePage === 'Tasks & Follow-ups' && canViewTasks && (
            <section className="role-panel role-empty-state">
              <span className="role-empty-icon"><Icon name="tasks" size={26} /></span>
              <h1>Tasks and follow-ups are not connected</h1>
              <p>
                The current backend has no task or follow-up API. Student records
                and their permitted updates remain available from the Students
                page.
              </p>
            </section>
          )}

          {activePage === 'Profile' && (
            <ProfilePage
              user={user}
              passwordError={passwordError}
              passwordMessage={passwordMessage}
              isChangingPassword={isChangingPassword}
              onPasswordChange={handlePasswordChange}
            />
          )}
        </main>
      </div>
    </div>
  )
}

function DashboardPage({
  isManager,
  state,
  teamState,
  onNavigate,
}: {
  isManager: boolean
  state: DashboardLoadState
  teamState: TeamLoadState
  onNavigate: (page: WorkspacePage) => void
}) {
  if (state.status === 'loading') {
    return <section className="role-panel role-loading">Loading workspace overview…</section>
  }
  if (state.status === 'error') {
    return (
      <section className="role-panel role-error" role="alert">
        <h1>Overview unavailable</h1>
        <p>{state.message}</p>
      </section>
    )
  }

  const summary = state.summary
  const teamCount =
    isManager && teamState.status === 'ready'
      ? String(teamState.employees.length)
      : '—'
  const metrics = [
    {
      label: isManager ? 'Team students' : 'My students',
      value: metricValue(summary.metrics.totalStudents),
      note: 'Permitted student records',
    },
    {
      label: 'New enquiries',
      value: metricValue(summary.metrics.newEnquiries),
      note: 'Records awaiting progress',
    },
    {
      label: 'Visa approved',
      value: metricValue(summary.metrics.visaApproved),
      note: 'Approved student records',
    },
    ...(isManager
      ? [{ label: 'Team members', value: teamCount, note: 'Direct reports' }]
      : []),
  ]

  return (
    <>
      <section className="role-hero">
        <div>
          <p>{isManager ? 'TEAM MANAGEMENT' : 'MY WORKSPACE'}</p>
          <h1>{isManager ? 'Keep your team moving.' : 'Stay focused on your students.'}</h1>
          <span>
            {isManager
              ? 'Review permitted team records, progress and direct reports.'
              : 'Review assigned students and update permitted information.'}
          </span>
        </div>
        <button onClick={() => onNavigate('Students')} type="button">
          Open students <Icon name="arrow" size={16} />
        </button>
      </section>

      <section aria-label="Workspace statistics" className="role-stat-grid">
        {metrics.map((metric) => (
          <article className="role-stat-card" key={metric.label}>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
            <small>{metric.note}</small>
          </article>
        ))}
      </section>

      <section className="role-dashboard-grid">
        <article className="role-panel">
          <div className="role-panel-heading">
            <div>
              <p>RECENT ACTIVITY</p>
              <h2>Latest permitted updates</h2>
            </div>
          </div>
          {summary.recentActivity.activities.length > 0 ? (
            <div className="role-activity-list">
              {summary.recentActivity.activities.map((activity) => (
                <div className="role-activity" key={activity.id}>
                  <span className={`role-activity-dot role-activity-${activity.tone}`} />
                  <div>
                    <strong>{activity.person}</strong>
                    <span>{activity.action} · {activity.subject}</span>
                  </div>
                  <time dateTime={activity.occurredAt}>
                    {new Date(activity.occurredAt).toLocaleDateString()}
                  </time>
                </div>
              ))}
            </div>
          ) : (
            <p className="role-muted">No permitted activity is available yet.</p>
          )}
        </article>

        <aside className="role-panel role-next-actions">
          <p>QUICK ACTIONS</p>
          <h2>Continue working</h2>
          <button onClick={() => onNavigate('Students')} type="button">
            Review students <Icon name="arrow" size={15} />
          </button>
          {isManager && (
            <button onClick={() => onNavigate('Team')} type="button">
              View direct reports <Icon name="arrow" size={15} />
            </button>
          )}
          <button onClick={() => onNavigate('Profile')} type="button">
            Account settings <Icon name="arrow" size={15} />
          </button>
        </aside>
      </section>
    </>
  )
}

function TeamPage({ state }: { state: TeamLoadState }) {
  if (state.status === 'loading') {
    return <section className="role-panel role-loading">Loading team members…</section>
  }
  if (state.status === 'error') {
    return <section className="role-panel role-error" role="alert">{state.message}</section>
  }

  return (
    <section className="role-panel">
      <div className="role-panel-heading">
        <div>
          <p>DIRECT REPORTS</p>
          <h1>My team</h1>
          <span>Only employee accounts assigned directly to you are shown.</span>
        </div>
        <strong>{state.employees.length}</strong>
      </div>
      {state.employees.length === 0 ? (
        <p className="role-muted">No direct reports are currently assigned.</p>
      ) : (
        <div className="role-team-grid">
          {state.employees.map((employee) => (
            <article className="role-team-card" key={employee.id}>
              <span className="role-team-avatar">
                {employee.firstName.charAt(0)}
                {employee.lastName.charAt(0)}
              </span>
              <div>
                <h2>{employee.firstName} {employee.lastName}</h2>
                <p>{employee.jobTitle || employee.roles.map((role) => role.name).join(', ')}</p>
                <span>{employee.email}</span>
              </div>
              <span className={`role-status role-status-${employee.status.toLowerCase()}`}>
                {employee.status}
              </span>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

function ProfilePage({
  user,
  passwordError,
  passwordMessage,
  isChangingPassword,
  onPasswordChange,
}: {
  user: AuthenticatedUser
  passwordError: string
  passwordMessage: string
  isChangingPassword: boolean
  onPasswordChange: (event: FormEvent<HTMLFormElement>) => void
}) {
  return (
    <section className="role-profile-grid">
      <article className="role-panel">
        <p>ACCOUNT PROFILE</p>
        <h1>{user.firstName} {user.lastName}</h1>
        <dl className="role-profile-details">
          <div><dt>Email</dt><dd>{user.email}</dd></div>
          <div><dt>Role</dt><dd>{roleName(user)}</dd></div>
          <div><dt>Organization</dt><dd>{user.organizationId}</dd></div>
          <div><dt>Phone</dt><dd>{user.phone || 'Not provided'}</dd></div>
        </dl>
      </article>

      <article className="role-panel">
        <p>ACCOUNT SECURITY</p>
        <h2>Change password</h2>
        <form className="role-password-form" onSubmit={onPasswordChange}>
          <label>
            Current password
            <input autoComplete="current-password" name="currentPassword" required type="password" />
          </label>
          <label>
            New password
            <input autoComplete="new-password" minLength={12} name="newPassword" required type="password" />
          </label>
          <label>
            Confirm new password
            <input autoComplete="new-password" minLength={12} name="confirmation" required type="password" />
          </label>
          {passwordError && <p className="role-form-error" role="alert">{passwordError}</p>}
          {passwordMessage && <p className="role-form-success" role="status">{passwordMessage}</p>}
          <button disabled={isChangingPassword} type="submit">
            {isChangingPassword ? 'Changing…' : 'Change password'}
          </button>
        </form>
      </article>
    </section>
  )
}

export default RoleBasedWorkspace
