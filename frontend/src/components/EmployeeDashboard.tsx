import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  apiClient,
  ApiError,
  type StudentApiRecord,
  type TaskApiRecord,
} from '../api/apiClient'
import { getSessionGreeting } from '../auth/dashboardGreeting'
import { PAGE_LABELS } from '../auth/navigation'
import type { DashboardSummary, Statistic } from '../data/dashboardData'
import type { SearchPage } from '../features/global-search/types'
import { formatAssignedLabel } from './ui/ownershipLabel'
import ActivityFeed from './ActivityFeed'
import StatCard from './StatCard'
import { WorkspaceQuickPanel } from './WorkspaceBar'

type EmployeeDashboardProps = {
  summary: DashboardSummary | null
  currentUserId: string
  isRefreshing: boolean
  dashboardError: string | null
  allowedPages: Set<string>
  greetingName: string
  onNavigate: (page: string) => void
  onOpenRecord: (page: SearchPage, id: string) => void
  onRefresh: () => void
}

function formatShortDate(iso: string): string {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return 'Date TBD'
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })
}

function isOverdueDate(iso: string): boolean {
  const time = Date.parse(iso)
  if (!Number.isFinite(time)) return false
  return time < Date.now()
}

function isTodayDate(iso: string): boolean {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return false
  const now = new Date()
  return (
    parsed.getFullYear() === now.getFullYear() &&
    parsed.getMonth() === now.getMonth() &&
    parsed.getDate() === now.getDate()
  )
}

function priorityTone(priority: string): string {
  if (priority === 'URGENT' || priority === 'HIGH') return 'tone-bad'
  if (priority === 'MEDIUM') return 'tone-warn'
  return 'tone-info'
}

export default function EmployeeDashboard({
  summary,
  currentUserId,
  isRefreshing,
  dashboardError,
  allowedPages,
  greetingName,
  onNavigate,
  onOpenRecord,
  onRefresh,
}: EmployeeDashboardProps) {
  const [myStudents, setMyStudents] = useState<StudentApiRecord[]>([])
  const [myStudentsTotal, setMyStudentsTotal] = useState<number | null>(null)
  const [myTasks, setMyTasks] = useState<TaskApiRecord[]>([])
  const [completedTaskCount, setCompletedTaskCount] = useState<number | null>(null)
  const [pendingTaskCount, setPendingTaskCount] = useState<number | null>(null)
  const [overdueTaskCount, setOverdueTaskCount] = useState<number | null>(null)
  const [completingTaskId, setCompletingTaskId] = useState<string | null>(null)
  const [workLoadError, setWorkLoadError] = useState<string | null>(null)
  const [workLoaded, setWorkLoaded] = useState(false)

  const canViewStudents = allowedPages.has(PAGE_LABELS.students)
  const canViewApplications = allowedPages.has(PAGE_LABELS.applications)
  const canViewTasks = allowedPages.has(PAGE_LABELS.tasks)

  const greeting = useMemo(() => getSessionGreeting(greetingName), [greetingName])

  const loadPersonalWork = useCallback(async () => {
    if (!currentUserId) return
    setWorkLoadError(null)
    try {
      const requests: Promise<unknown>[] = []
      const keys: string[] = []

      if (canViewStudents) {
        keys.push('students')
        requests.push(
          apiClient.listStudents({
            assignedEmployeeId: currentUserId,
            page: 1,
            pageSize: 5,
            sortBy: 'createdAt',
            sortOrder: 'desc',
          }),
        )
      }
      if (canViewTasks) {
        keys.push('openTasks')
        requests.push(
          apiClient.listTasks({
            view: 'open',
            assignedEmployeeId: currentUserId,
            page: 1,
            pageSize: 12,
            sortOrder: 'asc',
          }),
        )
        keys.push('overdueTasks')
        requests.push(
          apiClient.listTasks({
            view: 'overdue',
            assignedEmployeeId: currentUserId,
            page: 1,
            pageSize: 1,
          }),
        )
        keys.push('doneTasks')
        requests.push(
          apiClient.listTasks({
            view: 'completed',
            assignedEmployeeId: currentUserId,
            page: 1,
            pageSize: 1,
          }),
        )
      }

      if (requests.length === 0) {
        setWorkLoaded(true)
        return
      }

      const settled = await Promise.allSettled(requests)
      let firstError: string | null = null

      settled.forEach((result, index) => {
        const key = keys[index]
        if (result.status === 'rejected') {
          if (!firstError) {
            firstError =
              result.reason instanceof ApiError
                ? result.reason.message
                : 'Some of your assigned work could not be loaded.'
          }
          return
        }
        if (key === 'students') {
          const res = result.value as { data: StudentApiRecord[]; pagination: { total: number } }
          setMyStudents(
            res.data.filter((student) => student.assignedEmployeeId === currentUserId),
          )
          setMyStudentsTotal(res.pagination.total)
        } else if (key === 'openTasks') {
          const res = result.value as { data: TaskApiRecord[]; pagination: { total: number } }
          setMyTasks(
            res.data.filter((task) => task.assignedEmployeeId === currentUserId),
          )
          setPendingTaskCount(res.pagination.total)
        } else if (key === 'overdueTasks') {
          const res = result.value as { pagination: { total: number } }
          setOverdueTaskCount(res.pagination.total)
        } else if (key === 'doneTasks') {
          const res = result.value as { pagination: { total: number } }
          setCompletedTaskCount(res.pagination.total)
        }
      })

      if (firstError) setWorkLoadError(firstError)
    } finally {
      setWorkLoaded(true)
    }
  }, [canViewStudents, canViewTasks, currentUserId])

  useEffect(() => {
    void Promise.resolve().then(() => loadPersonalWork())
  }, [loadPersonalWork])

  const handleRefreshAll = useCallback(() => {
    onRefresh()
    void loadPersonalWork()
  }, [onRefresh, loadPersonalWork])

  const handleCompleteTask = useCallback(
    async (taskId: string) => {
      if (completingTaskId) return
      setCompletingTaskId(taskId)
      setWorkLoadError(null)
      try {
        await apiClient.completeTask(taskId)
        setMyTasks((prev) => prev.filter((item) => item.id !== taskId))
        setPendingTaskCount((prev) => (prev !== null ? Math.max(0, prev - 1) : null))
        setCompletedTaskCount((prev) => (prev !== null ? prev + 1 : 1))
        void loadPersonalWork()
        onRefresh()
      } catch (err) {
        setWorkLoadError(
          err instanceof ApiError
            ? err.message
            : 'Could not mark that task complete. Try again in a moment.',
        )
      } finally {
        setCompletingTaskId(null)
      }
    },
    [completingTaskId, loadPersonalWork, onRefresh],
  )

  const overdueCount = overdueTaskCount ?? 0

  const activeApplicationsValue =
    summary?.metrics.activeApplications.status === 'available'
      ? summary.metrics.activeApplications.value
      : null

  const assignedStudentsCount = myStudentsTotal

  const isInitialLoading =
    (summary === null && isRefreshing) || (!workLoaded && (canViewStudents || canViewTasks))

  const pendingCountDisplay = pendingTaskCount

  const doneCount = completedTaskCount ?? 0
  const openForProgress = pendingCountDisplay ?? 0
  const totalForProgress = doneCount + openForProgress
  const progressPercent =
    totalForProgress > 0 ? Math.round((doneCount / totalForProgress) * 100) : 0

  const dailyStats: { page: string; statistic: Statistic }[] = [
    {
      page: PAGE_LABELS.students,
      statistic: {
        label: 'Assigned students',
        icon: 'students',
        availability: canViewStudents || isInitialLoading ? 'available' : 'no-access',
        value:
          !canViewStudents
            ? 'No access'
            : isInitialLoading || assignedStudentsCount === null
              ? '—'
              : String(assignedStudentsCount),
        note: 'Students assigned to you',
      },
    },
    {
      page: PAGE_LABELS.applications,
      statistic: {
        label: 'Active applications',
        icon: 'applications',
        availability:
          activeApplicationsValue !== null || isInitialLoading ? 'available' : 'no-access',
        value: isInitialLoading
          ? '—'
          : activeApplicationsValue !== null
            ? String(activeApplicationsValue)
            : 'No access',
        note: 'Applications visible in your scope',
      },
    },
    {
      page: PAGE_LABELS.tasks,
      statistic: {
        label: 'Pending tasks',
        icon: 'enquiries',
        availability: canViewTasks || isInitialLoading ? 'available' : 'no-access',
        value:
          !canViewTasks
            ? 'No access'
            : isInitialLoading || pendingCountDisplay === null
              ? '—'
              : String(pendingCountDisplay),
        note: 'Open tasks assigned to you',
      },
    },
    {
      page: PAGE_LABELS.tasks,
      statistic: {
        label: 'Overdue tasks',
        icon: 'visa',
        availability: canViewTasks || isInitialLoading ? 'available' : 'no-access',
        value:
          !canViewTasks
            ? 'No access'
            : isInitialLoading || overdueTaskCount === null
              ? '—'
              : String(overdueCount),
        note: overdueCount > 0 ? 'Needs a quick check-in' : 'Nothing overdue right now',
      },
    },
  ]

  const upcomingDeadlines = summary?.upcomingDeadlines.items ?? []
  const errorToShow = dashboardError || workLoadError

  const visibleTasks = useMemo(() => {
    const sorted = [...myTasks].sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))
    return sorted.slice(0, 6)
  }, [myTasks])

  return (
    <div className="pel-dashboard pel-employee-dashboard">
      <section aria-labelledby="page-title" className="pel-dashboard-header">
        <div>
          <h1 id="page-title">{greeting}</h1>
          <p>Here’s what’s on your plate today.</p>
        </div>
        <div className="pel-dashboard-header-actions">
          <button
            className="pel-secondary-action"
            disabled={isRefreshing}
            onClick={handleRefreshAll}
            type="button"
          >
            {isRefreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </section>

      {errorToShow && (
        <div className="pel-inline-alert is-error pel-alert-with-action" role="alert">
          <span>{errorToShow}</span>
          <button className="pel-secondary-action" onClick={handleRefreshAll} type="button">
            Try again
          </button>
        </div>
      )}

      {canViewTasks && (
        <section aria-label="Task progress" className="panel pel-emp-progress-card">
          <div className="pel-emp-progress-top">
            <div>
              <h2>Your task progress</h2>
              <p>
                {totalForProgress === 0
                  ? 'No tasks assigned yet — your progress bar will light up once tasks land here.'
                  : `${doneCount} completed out of ${totalForProgress} assigned task${totalForProgress === 1 ? '' : 's'}`}
              </p>
            </div>
            <span className="pel-emp-progress-pct">{progressPercent}%</span>
          </div>
          <div
            aria-label={`Task completion ${progressPercent}%`}
            aria-valuemax={100}
            aria-valuemin={0}
            aria-valuenow={progressPercent}
            className="pel-emp-progress-track"
            role="progressbar"
          >
            <i style={{ width: `${progressPercent}%` }} />
          </div>
        </section>
      )}

      <section aria-label="My daily numbers" className="pel-kpi-grid">
        {dailyStats.map(({ page, statistic }) => (
          <StatCard
            key={statistic.label}
            onClick={() => {
              if (allowedPages.has(page)) onNavigate(page)
            }}
            statistic={statistic}
          />
        ))}
      </section>

      <section className="pel-overview-secondary-grid pel-emp-main-grid">
        <section aria-labelledby="emp-tasks-title" className="panel tasks-due-panel">
          <div className="panel-heading">
            <div>
              <h2 id="emp-tasks-title">My tasks & follow-ups</h2>
              <p>
                {!canViewTasks
                  ? 'You don’t have access to tasks'
                  : overdueCount > 0
                    ? `${overdueCount} overdue · focus on these first`
                    : 'Your next assigned tasks, ordered by due date'}
              </p>
            </div>
            {canViewTasks && (
              <button
                className="pel-text-action"
                onClick={() => onNavigate(PAGE_LABELS.tasks)}
                type="button"
              >
                Open tasks <span aria-hidden="true">→</span>
              </button>
            )}
          </div>

          {!canViewTasks ? (
            <div className="pel-empty-state">
              <strong>Access restricted</strong>
              <p>Your account doesn’t have permission to view tasks.</p>
            </div>
          ) : visibleTasks.length > 0 ? (
            <ul className="pel-due-task-list pel-emp-task-list">
              {visibleTasks.map((task) => {
                const overdue = isOverdueDate(task.dueAt)
                const today = isTodayDate(task.dueAt)
                const linked =
                  task.student?.fullName ||
                  task.application?.university ||
                  task.lead?.fullName ||
                  null
                return (
                  <li className={overdue ? 'is-overdue' : ''} key={task.id}>
                    <div className="pel-emp-task-main">
                      <button
                        className="pel-emp-link-row"
                        onClick={() => onOpenRecord('My Tasks', task.id)}
                        type="button"
                      >
                        <strong>{task.title}</strong>
                      </button>
                      <span>
                        {task.category}
                        {linked ? ` · ${linked}` : ''} · Due {formatShortDate(task.dueAt)}
                      </span>
                    </div>
                    <div className="pel-emp-task-actions">
                      <span
                        className={`pel-tone-badge ${
                          overdue ? 'tone-bad' : today ? 'tone-warn' : priorityTone(task.priority)
                        }`}
                      >
                        {overdue ? 'Overdue' : today ? 'Today' : task.priority}
                      </span>
                      <button
                        aria-label={`Mark ${task.title} as done`}
                        className="pel-emp-done-btn"
                        disabled={completingTaskId === task.id}
                        onClick={() => void handleCompleteTask(task.id)}
                        type="button"
                      >
                        {completingTaskId === task.id ? 'Saving…' : 'Done'}
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <div className="pel-empty-state">
              <strong>{workLoaded ? 'All clear for now' : 'Checking your tasks…'}</strong>
              <p>
                {workLoaded
                  ? 'No pending tasks assigned to you right now.'
                  : 'Pulling your latest follow-ups.'}
              </p>
            </div>
          )}
        </section>

        <section aria-labelledby="emp-deadlines-title" className="panel pel-deadline-list">
          <div className="panel-heading">
            <div>
              <h2 id="emp-deadlines-title">Upcoming deadlines</h2>
              <p>Dates coming up in the next 30 days</p>
            </div>
            {canViewApplications && (
              <button
                className="pel-text-action"
                onClick={() => onNavigate(PAGE_LABELS.applications)}
                type="button"
              >
                Applications <span aria-hidden="true">→</span>
              </button>
            )}
          </div>

          {summary?.upcomingDeadlines.status === 'not_authorized' ? (
            <div className="pel-empty-state">
              <strong>Access restricted</strong>
              <p>Your account doesn’t include application deadline access.</p>
            </div>
          ) : upcomingDeadlines.length === 0 ? (
            <div className="pel-empty-state">
              <strong>No deadlines coming up</strong>
              <p>Nothing due for applications in your scope in the next 30 days.</p>
            </div>
          ) : (
            <ul>
              {upcomingDeadlines.map((item) => (
                <li key={item.id}>
                  <div>
                    <strong>{item.studentName}</strong>
                    <span>
                      {item.university} · {item.label}
                    </span>
                  </div>
                  <span className="pel-tone-badge tone-warn">
                    <time>{formatShortDate(item.dueDate)}</time>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </section>

      <section className="pel-overview-secondary-grid">
        <section aria-labelledby="emp-students-title" className="panel">
          <div className="panel-heading">
            <div>
              <h2 id="emp-students-title">My assigned students</h2>
              <p>Newest students assigned directly to you</p>
            </div>
            {canViewStudents && (
              <button
                className="pel-text-action"
                onClick={() => onNavigate(PAGE_LABELS.students)}
                type="button"
              >
                View all <span aria-hidden="true">→</span>
              </button>
            )}
          </div>

          {!canViewStudents ? (
            <div className="pel-empty-state">
              <strong>Access restricted</strong>
              <p>Your account doesn’t have permission to view students.</p>
            </div>
          ) : myStudents.length === 0 ? (
            <div className="pel-empty-state">
              <strong>{workLoaded ? 'No students assigned yet' : 'Checking your students…'}</strong>
              <p>
                {workLoaded
                  ? 'Students assigned to you will show up here for quick access.'
                  : 'Loading your assigned student profiles.'}
              </p>
            </div>
          ) : (
            <ul className="pel-due-task-list pel-emp-student-list">
              {myStudents.map((student) => (
                <li key={student.id}>
                  <div>
                    <button
                      className="pel-emp-link-row"
                      onClick={() => onOpenRecord('Students', student.id)}
                      type="button"
                    >
                      <strong>{student.fullName}</strong>
                    </button>
                    <span>
                      {student.reference}
                      {student.intendedDestination ? ` · ${student.intendedDestination}` : ''}
                      {' · '}
                      {formatAssignedLabel(
                        student.assignedEmployeeId,
                        student.assignedEmployee,
                        currentUserId,
                      )}
                    </span>
                  </div>
                  <span className="pel-status-badge">{student.status}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <ActivityFeed
          activities={summary?.recentActivity.activities ?? []}
          allowedPages={allowedPages}
          onOpenRecord={onOpenRecord}
          status={summary?.recentActivity.status ?? 'available'}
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
