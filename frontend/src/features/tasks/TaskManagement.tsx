import { useEffect, useMemo, useState } from 'react'
import {
  APPLICATION_STORAGE_KEY,
  isApplicationRecord,
  sampleApplications,
} from '../applications/applicationData'
import type { ApplicationRecord } from '../applications/types'
import {
  isLeadRecord,
  LEAD_STORAGE_KEY,
  sampleLeads,
} from '../leads/leadData'
import type { Lead } from '../leads/types'
import {
  isStudentRecord,
  sampleStudents,
  STUDENT_STORAGE_KEY,
} from '../students/studentData'
import type { Student } from '../students/types'
import FollowUpForm from './FollowUpForm'
import FollowUpTable from './FollowUpTable'
import TaskDetails from './TaskDetails'
import TaskForm from './TaskForm'
import TaskTable from './TaskTable'
import {
  createFollowUpId,
  createTaskId,
  currentDemoEmployee,
  getLocalDateTime,
  getTaskDateTime,
  getTaskReminderCount,
  isFollowUpReminder,
  isTaskOverdue,
  isTaskStore,
  isTaskUpcoming,
  TASK_STORAGE_KEY,
  sampleTaskStore,
  getTaskCategories,
  taskPriorities,
  taskStatuses,
} from './taskData'
import { getEmployeeNames } from '../employees/employeeData'
import { dispatchDemoDataUpdated } from '../settings/systemSettingsData'
import type {
  FollowUpFormValues,
  FollowUpRecord,
  TaskFormValues,
  TaskRecord,
  TaskStatus,
  TaskStore,
} from './types'
import './Tasks.css'

type TaskManagementProps = {
  searchQuery: string
  onSearchQueryChange: (value: string) => void
  onReminderCountChange: (count: number) => void
  recordToOpen?: { id: string; token: number } | null
}

type RelatedLoadResult = {
  students: Student[]
  leads: Lead[]
  applications: ApplicationRecord[]
  errors: string[]
}

type ActiveTab = 'tasks' | 'followups'
type QuickFilter = 'all' | 'mine' | 'today' | 'upcoming' | 'overdue' | 'completed'

type ReminderItem = {
  id: string
  title: string
  dueAt: string
  isOverdue: boolean
  taskId: string
  kind: 'task' | 'follow-up'
}

const blankFollowUpPrefill = {
  taskId: '',
  studentId: '',
  leadId: '',
}

function readRecords<T>(
  storageKey: string,
  fallback: T[],
  isRecord: (value: unknown) => value is T,
  label: string,
) {
  try {
    const stored = window.localStorage.getItem(storageKey)
    if (stored === null) return { records: fallback, error: null }

    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed) || !parsed.every(isRecord)) {
      return {
        records: fallback,
        error: `Saved ${label} are invalid. Included fictional sample records are shown instead.`,
      }
    }
    return { records: parsed, error: null }
  } catch (error) {
    const reason =
      error instanceof SyntaxError
        ? `Saved ${label} contain invalid JSON.`
        : `Browser storage could not read ${label}.`
    return {
      records: fallback,
      error: `${reason} Included fictional sample records are shown instead.`,
    }
  }
}

function loadRelatedRecords(): RelatedLoadResult {
  const students = readRecords(
    STUDENT_STORAGE_KEY,
    sampleStudents,
    isStudentRecord,
    'student records',
  )
  const leads = readRecords(LEAD_STORAGE_KEY, sampleLeads, isLeadRecord, 'lead records')
  const applications = readRecords(
    APPLICATION_STORAGE_KEY,
    sampleApplications,
    isApplicationRecord,
    'application records',
  )
  return {
    students: students.records,
    leads: leads.records,
    applications: applications.records,
    errors: [students.error, leads.error, applications.error].filter(
      (error): error is string => Boolean(error),
    ),
  }
}

function loadTaskStore(): { store: TaskStore; error: string | null } {
  try {
    const saved = window.localStorage.getItem(TASK_STORAGE_KEY)
    if (saved === null) {
      window.localStorage.setItem(TASK_STORAGE_KEY, JSON.stringify(sampleTaskStore))
      return { store: sampleTaskStore, error: null }
    }

    const parsed: unknown = JSON.parse(saved)
    if (!isTaskStore(parsed)) {
      return {
        store: sampleTaskStore,
        error: 'Saved task data is invalid. Included fictional task and follow-up records are shown instead.',
      }
    }
    return { store: parsed, error: null }
  } catch (error) {
    const reason =
      error instanceof SyntaxError
        ? 'Saved task data contains invalid JSON.'
        : 'Browser storage could not load task data.'
    return {
      store: sampleTaskStore,
      error: `${reason} Included fictional records are shown instead.`,
    }
  }
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Unknown browser storage error.'
}

function isActive(task: TaskRecord) {
  return task.status !== 'Completed' && task.status !== 'Cancelled'
}

function TaskManagement({
  searchQuery,
  onSearchQueryChange,
  onReminderCountChange,
  recordToOpen,
}: TaskManagementProps) {
  const [loadedStore] = useState(loadTaskStore)
  const [related] = useState(loadRelatedRecords)
  const [now, setNow] = useState(() => new Date())
  const [store, setStore] = useState(loadedStore.store)
  const [storageError, setStorageError] = useState(
    [loadedStore.error, ...related.errors].filter(Boolean).join(' ') || null,
  )
  const [activeTab, setActiveTab] = useState<ActiveTab>('tasks')
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all')
  const [employeeFilter, setEmployeeFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [studentFilter, setStudentFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [followUpEmployeeFilter, setFollowUpEmployeeFilter] = useState('')
  const [followUpStudentFilter, setFollowUpStudentFilter] = useState('')
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(
    recordToOpen?.id ?? null,
  )
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false)
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const [isFollowUpFormOpen, setIsFollowUpFormOpen] = useState(false)
  const [followUpPrefill, setFollowUpPrefill] = useState(blankFollowUpPrefill)
  const [confirmation, setConfirmation] = useState('')
  const taskCategories = getTaskCategories()
  const employeeFilterOptions = [
    ...new Set([
      ...getEmployeeNames(),
      ...store.tasks.map((task) => task.assignedEmployee),
      ...store.followUps.map((followUp) => followUp.employee),
    ]),
  ].sort((first, second) => first.localeCompare(second))

  const studentsById = useMemo(
    () => new Map(related.students.map((student) => [student.id, student])),
    [related.students],
  )
  const leadsById = useMemo(
    () => new Map(related.leads.map((lead) => [lead.id, lead])),
    [related.leads],
  )
  const applicationsById = useMemo(
    () => new Map(related.applications.map((application) => [application.id, application])),
    [related.applications],
  )

  const today = getLocalDateTime(now).slice(0, 10)
  const activeTasks = store.tasks.filter(isActive)
  const myTasks = activeTasks.filter(
    (task) => task.assignedEmployee === currentDemoEmployee,
  )
  const todaysTasks = activeTasks.filter((task) => task.dueAt.slice(0, 10) === today)
  const upcomingTasks = activeTasks.filter((task) => isTaskUpcoming(task, now))
  const overdueTasks = activeTasks.filter((task) => isTaskOverdue(task, now))
  const completedTasks = store.tasks.filter((task) => task.status === 'Completed')
  const followUpReminders = store.followUps.filter((followUp) =>
    isFollowUpReminder(followUp, now),
  )
  const overdueFollowUps = followUpReminders.filter(
    (followUp) => new Date(followUp.nextFollowUpAt).getTime() < now.getTime(),
  )
  const upcomingFollowUps = followUpReminders.filter(
    (followUp) => new Date(followUp.nextFollowUpAt).getTime() >= now.getTime(),
  )

  useEffect(() => {
    onReminderCountChange(getTaskReminderCount(store, now))
  }, [now, onReminderCountChange, store])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const filteredTasks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return store.tasks
      .filter((task) => {
        const student =
          studentsById.get(task.studentId) ??
          studentsById.get(applicationsById.get(task.applicationId)?.studentId ?? '') ??
          studentsById.get(leadsById.get(task.leadId)?.conversion?.studentId ?? '')
        const lead = leadsById.get(task.leadId)
        const application = applicationsById.get(task.applicationId)
        const searchParts = [
          task.id,
          task.title,
          task.description,
          task.notes,
          task.category,
          task.assignedEmployee,
          task.priority,
          task.status,
          student?.fullName ?? '',
          student?.id ?? '',
          lead?.fullName ?? '',
          lead?.id ?? '',
          application?.id ?? '',
          application?.university ?? '',
        ]
        const matchesSearch = !query || searchParts.join(' ').toLowerCase().includes(query)
        const matchesEmployee =
          !employeeFilter || task.assignedEmployee === employeeFilter
        const matchesCategory = !categoryFilter || task.category === categoryFilter
        const matchesPriority = !priorityFilter || task.priority === priorityFilter
        const matchesStatus = !statusFilter || task.status === statusFilter
        const matchesStudent =
          !studentFilter ||
          task.studentId === studentFilter ||
          application?.studentId === studentFilter ||
          lead?.conversion?.studentId === studentFilter
        const dueDate = task.dueAt.slice(0, 10)
        const matchesDateFrom = !dateFrom || dueDate >= dateFrom
        const matchesDateTo = !dateTo || dueDate <= dateTo
        let matchesQuickFilter = true

        switch (quickFilter) {
          case 'mine':
            matchesQuickFilter = task.assignedEmployee === currentDemoEmployee && isActive(task)
            break
          case 'today':
            matchesQuickFilter = dueDate === today && isActive(task)
            break
          case 'upcoming':
            matchesQuickFilter = isTaskUpcoming(task, now)
            break
          case 'overdue':
            matchesQuickFilter = isTaskOverdue(task, now)
            break
          case 'completed':
            matchesQuickFilter = task.status === 'Completed'
            break
          case 'all':
          default:
            break
        }

        return (
          matchesSearch &&
          matchesEmployee &&
          matchesCategory &&
          matchesPriority &&
          matchesStatus &&
          matchesStudent &&
          matchesDateFrom &&
          matchesDateTo &&
          matchesQuickFilter
        )
      })
      .sort((first, second) => first.dueAt.localeCompare(second.dueAt))
  }, [
    applicationsById,
    categoryFilter,
    dateFrom,
    dateTo,
    employeeFilter,
    leadsById,
    now,
    priorityFilter,
    quickFilter,
    searchQuery,
    statusFilter,
    store.tasks,
    studentFilter,
    studentsById,
    today,
  ])

  const filteredFollowUps = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return store.followUps
      .filter((followUp) => {
        const student = studentsById.get(followUp.studentId)
        const lead = leadsById.get(followUp.leadId)
        const task = store.tasks.find((record) => record.id === followUp.taskId)
        const matchesSearch =
          !query ||
          [
            followUp.id,
            followUp.interactionType,
            followUp.employee,
            followUp.notes,
            student?.fullName ?? '',
            student?.id ?? '',
            lead?.fullName ?? '',
            lead?.id ?? '',
            task?.title ?? '',
            task?.id ?? '',
          ]
            .join(' ')
            .toLowerCase()
            .includes(query)
        const matchesEmployee =
          !followUpEmployeeFilter || followUp.employee === followUpEmployeeFilter
        const matchesStudent =
          !followUpStudentFilter ||
          followUp.studentId === followUpStudentFilter ||
          leadsById.get(followUp.leadId)?.conversion?.studentId === followUpStudentFilter

        return matchesSearch && matchesEmployee && matchesStudent
      })
      .sort((first, second) => second.occurredAt.localeCompare(first.occurredAt))
  }, [
    followUpEmployeeFilter,
    followUpStudentFilter,
    leadsById,
    searchQuery,
    store.followUps,
    store.tasks,
    studentsById,
  ])

  const selectedTask = store.tasks.find((task) => task.id === selectedTaskId)
  const editingTask = editingTaskId
    ? store.tasks.find((task) => task.id === editingTaskId)
    : undefined
  const taskFollowUps = selectedTask
    ? store.followUps
        .filter((followUp) => followUp.taskId === selectedTask.id)
        .sort((first, second) => second.occurredAt.localeCompare(first.occurredAt))
    : []

  const reminderItems = useMemo<ReminderItem[]>(() => {
    const taskItems: ReminderItem[] = store.tasks
      .filter((task) => isTaskOverdue(task, now) || isTaskUpcoming(task, now))
      .map((task) => ({
        id: task.id,
        title: task.title,
        dueAt: task.dueAt,
        isOverdue: isTaskOverdue(task, now),
        taskId: task.id,
        kind: 'task',
      }))
    const followUpItems: ReminderItem[] = followUpReminders.map((followUp) => {
      const student = studentsById.get(followUp.studentId)
      const lead = leadsById.get(followUp.leadId)
      return {
        id: followUp.id,
        title: `Follow-up · ${student?.fullName ?? lead?.fullName ?? 'Contact'}`,
        dueAt: followUp.nextFollowUpAt,
        isOverdue: new Date(followUp.nextFollowUpAt).getTime() < now.getTime(),
        taskId: followUp.taskId,
        kind: 'follow-up',
      }
    })
    return [...taskItems, ...followUpItems].sort((first, second) =>
      first.dueAt.localeCompare(second.dueAt),
    )
  }, [followUpReminders, leadsById, now, store.tasks, studentsById])

  function persistStore(updatedStore: TaskStore) {
    setStore(updatedStore)
    try {
      window.localStorage.setItem(TASK_STORAGE_KEY, JSON.stringify(updatedStore))
      dispatchDemoDataUpdated()
      setStorageError(null)
      return true
    } catch (error) {
      setStorageError(
        `Changes are active for this page session, but browser storage could not save them: ${getErrorMessage(error)}`,
      )
      return false
    }
  }

  function handleSaveTask(values: TaskFormValues) {
    const application = applicationsById.get(values.applicationId)
    if (
      (values.studentId && !studentsById.has(values.studentId)) ||
      (values.leadId && !leadsById.has(values.leadId)) ||
      (values.applicationId && !application)
    ) {
      setStorageError('A selected related record is no longer available. Review the task links and try again.')
      return
    }
    if (application && application.studentId !== values.studentId) {
      setStorageError('The selected application does not belong to the selected student.')
      return
    }

    const now = new Date().toISOString()
    if (editingTaskId) {
      const currentTask = store.tasks.find((task) => task.id === editingTaskId)
      if (!currentTask) {
        setStorageError('This task no longer exists. Reload the page before editing.')
        return
      }
      const statusHistory =
        currentTask.status === values.status
          ? currentTask.statusHistory
          : [
              {
                id: `${currentTask.id}-${Date.now()}-status`,
                status: values.status,
                changedAt: now,
                changedBy: currentDemoEmployee,
                note: `Status changed from ${currentTask.status} to ${values.status}.`,
              },
              ...currentTask.statusHistory,
            ]
      const updatedTask: TaskRecord = {
        ...currentTask,
        ...values,
        updatedAt: now,
        statusHistory,
      }
      const saved = persistStore({
        ...store,
        tasks: store.tasks.map((task) =>
          task.id === editingTaskId ? updatedTask : task,
        ),
      })
      setIsTaskFormOpen(false)
      setEditingTaskId(null)
      setConfirmation(
        saved
          ? `${updatedTask.id} was updated.`
          : `${updatedTask.id} was updated for this page session only.`,
      )
      return
    }

    const id = createTaskId(store.tasks)
    const task: TaskRecord = {
      ...values,
      id,
      createdAt: now,
      updatedAt: now,
      statusHistory: [
        {
          id: `${id}-status-1`,
          status: values.status,
          changedAt: now,
          changedBy: currentDemoEmployee,
          note: `Task created with status ${values.status}.`,
        },
      ],
    }
    const saved = persistStore({ ...store, tasks: [task, ...store.tasks] })
    setIsTaskFormOpen(false)
    setConfirmation(
      saved
        ? `${id} was created.`
        : `${id} was created for this page session only.`,
    )
  }

  function handleStatusChange(taskId: string, status: TaskStatus) {
    const currentTask = store.tasks.find((task) => task.id === taskId)
    if (!currentTask || currentTask.status === status) return
    const now = new Date().toISOString()
    const saved = persistStore({
      ...store,
      tasks: store.tasks.map((task) =>
        task.id === taskId
          ? {
              ...task,
              status,
              updatedAt: now,
              statusHistory: [
                {
                  id: `${taskId}-${Date.now()}-status`,
                  status,
                  changedAt: now,
                  changedBy: currentDemoEmployee,
                  note: `Status changed from ${currentTask.status} to ${status}.`,
                },
                ...task.statusHistory,
              ],
            }
          : task,
      ),
    })
    setConfirmation(
      saved
        ? `${taskId} status updated to ${status}.`
        : `${taskId} status updated for this page session only.`,
    )
  }

  function handleDeleteTask(task: TaskRecord) {
    if (!window.confirm(`Delete ${task.id} — ${task.title}? This cannot be undone.`)) {
      return
    }
    const saved = persistStore({
      tasks: store.tasks.filter((record) => record.id !== task.id),
      followUps: store.followUps.map((followUp) =>
        followUp.taskId === task.id ? { ...followUp, taskId: '' } : followUp,
      ),
    })
    setSelectedTaskId(null)
    setConfirmation(
      saved
        ? `${task.id} was deleted. Its interaction history was retained.`
        : `${task.id} was removed for this page session only.`,
    )
  }

  function handleSaveFollowUp(values: FollowUpFormValues) {
    const task = values.taskId
      ? store.tasks.find((record) => record.id === values.taskId)
      : undefined
    if (!values.studentId && !values.leadId) {
      setStorageError('Select an existing student or lead before saving this interaction.')
      return
    }
    if (
      (values.studentId && !studentsById.has(values.studentId)) ||
      (values.leadId && !leadsById.has(values.leadId))
    ) {
      setStorageError('A selected student or lead is no longer available. Review the links and try again.')
      return
    }
    if (values.taskId && !task) {
      setStorageError('The selected task no longer exists. Select another task.')
      return
    }
    if (
      task &&
      ((task.studentId && values.studentId && task.studentId !== values.studentId) ||
        (task.leadId && values.leadId && task.leadId !== values.leadId))
    ) {
      setStorageError('The follow-up record does not match the selected task links.')
      return
    }

    const followUp: FollowUpRecord = {
      ...values,
      id: createFollowUpId(store.followUps),
      occurredAt: new Date().toISOString(),
      nextFollowUpCompletedAt: '',
    }
    const saved = persistStore({
      ...store,
      followUps: [followUp, ...store.followUps],
    })
    setIsFollowUpFormOpen(false)
    setConfirmation(
      saved
        ? `Follow-up ${followUp.id} was recorded.`
        : `Follow-up ${followUp.id} was recorded for this page session only.`,
    )
  }

  function handleCompleteFollowUp(followUpId: string) {
    const now = new Date().toISOString()
    const saved = persistStore({
      ...store,
      followUps: store.followUps.map((followUp) =>
        followUp.id === followUpId
          ? { ...followUp, nextFollowUpCompletedAt: now }
          : followUp,
      ),
    })
    setConfirmation(
      saved
        ? 'Follow-up reminder marked complete.'
        : 'Follow-up reminder completed for this page session only.',
    )
  }

  function openFollowUp(prefill = blankFollowUpPrefill) {
    setFollowUpPrefill(prefill)
    setIsFollowUpFormOpen(true)
    setConfirmation('')
  }

  function clearTaskFilters() {
    setQuickFilter('all')
    setEmployeeFilter('')
    setCategoryFilter('')
    setPriorityFilter('')
    setStatusFilter('')
    setStudentFilter('')
    setDateFrom('')
    setDateTo('')
    onSearchQueryChange('')
  }

  const hasTaskFilters = Boolean(
    searchQuery || quickFilter !== 'all' || employeeFilter || categoryFilter ||
    priorityFilter || statusFilter || studentFilter || dateFrom || dateTo,
  )
  const taskDueReminders = overdueTasks.length + upcomingTasks.length

  return (
    <div className="student-page task-page">
      <div className="student-demo-notice">
        <span className="student-demo-dot" />
        <span>
          <strong>Frontend demo data</strong>
          <span className="student-notice-divider">·</span>
          Fictional tasks, assignments and follow-up history are saved in this browser.
        </span>
      </div>

      {storageError && (
        <div className="student-storage-message" role="alert">{storageError}</div>
      )}
      {confirmation && (
        <div className="student-confirmation" role="status">
          {confirmation}
          <button
            aria-label="Dismiss confirmation"
            onClick={() => setConfirmation('')}
            type="button"
          >
            ×
          </button>
        </div>
      )}

      <header className="student-page-heading task-page-heading">
        <div>
          <p className="student-eyebrow">WORK PLANNING</p>
          <h1>Tasks &amp; Follow-ups</h1>
          <p>Coordinate team actions and keep student or lead contacts on schedule.</p>
        </div>
        <div className="task-page-actions">
          <button
            className="student-secondary-button"
            onClick={() => openFollowUp()}
            type="button"
          >
            Log follow-up
          </button>
          <button
            className="student-primary-button"
            onClick={() => {
              setEditingTaskId(null)
              setIsTaskFormOpen(true)
              setConfirmation('')
            }}
            type="button"
          >
            <span aria-hidden="true">+</span>
            Create task
          </button>
        </div>
      </header>

      <section aria-label="Task reminders" className={`task-reminder-banner${overdueTasks.length + overdueFollowUps.length ? ' task-reminder-overdue' : ''}`}>
        <span aria-hidden="true" className="task-reminder-icon">
          {overdueTasks.length + overdueFollowUps.length ? '!' : '◷'}
        </span>
        <div>
          <strong>In-app reminders</strong>
          <p>
            {overdueTasks.length + overdueFollowUps.length
              ? `${overdueTasks.length + overdueFollowUps.length} overdue item${overdueTasks.length + overdueFollowUps.length === 1 ? '' : 's'} need attention`
              : 'No overdue items'}
            {' · '}
            {upcomingTasks.length + upcomingFollowUps.length} upcoming in the next 7 days
          </p>
        </div>
        <span className="task-reminder-caption">
          Browser-only · No email, SMS or push notifications
        </span>
      </section>

      <div aria-label="Task overview" className="student-summary-row task-summary-row">
        <button
          aria-pressed={quickFilter === 'mine'}
          className={`student-summary-card task-summary-card${quickFilter === 'mine' ? ' task-summary-active' : ''}`}
          onClick={() => setQuickFilter(quickFilter === 'mine' ? 'all' : 'mine')}
          type="button"
        >
          <span className="summary-label">My tasks</span>
          <strong>{myTasks.length}</strong>
          <span className="summary-caption">Assigned to {currentDemoEmployee}</span>
        </button>
        <button
          aria-pressed={quickFilter === 'today'}
          className={`student-summary-card task-summary-card${quickFilter === 'today' ? ' task-summary-active' : ''}`}
          onClick={() => setQuickFilter(quickFilter === 'today' ? 'all' : 'today')}
          type="button"
        >
          <span className="summary-label">Today&apos;s tasks</span>
          <strong>{todaysTasks.length}</strong>
          <span className="summary-caption">Due today · {today}</span>
        </button>
        <button
          aria-pressed={quickFilter === 'upcoming'}
          className={`student-summary-card task-summary-card${quickFilter === 'upcoming' ? ' task-summary-active' : ''}`}
          onClick={() => setQuickFilter(quickFilter === 'upcoming' ? 'all' : 'upcoming')}
          type="button"
        >
          <span className="summary-label">Upcoming tasks</span>
          <strong>{upcomingTasks.length}</strong>
          <span className="summary-caption">Due within 7 days</span>
        </button>
        <button
          aria-pressed={quickFilter === 'overdue'}
          className={`student-summary-card task-summary-card${overdueTasks.length ? ' task-summary-overdue' : ''}${quickFilter === 'overdue' ? ' task-summary-active' : ''}`}
          onClick={() => setQuickFilter(quickFilter === 'overdue' ? 'all' : 'overdue')}
          type="button"
        >
          <span className="summary-label">Overdue tasks</span>
          <strong>{overdueTasks.length}</strong>
          <span className="summary-caption">Requires follow-up</span>
        </button>
        <button
          aria-pressed={quickFilter === 'completed'}
          className={`student-summary-card task-summary-card${quickFilter === 'completed' ? ' task-summary-active' : ''}`}
          onClick={() => setQuickFilter(quickFilter === 'completed' ? 'all' : 'completed')}
          type="button"
        >
          <span className="summary-label">Completed tasks</span>
          <strong>{completedTasks.length}</strong>
          <span className="summary-caption">All recorded completions</span>
        </button>
      </div>

      {reminderItems.length > 0 && (
        <section aria-label="Upcoming and overdue reminders" className="task-reminder-list">
          <div className="task-reminder-list-heading">
            <div>
              <h2>Reminder queue</h2>
              <p>{taskDueReminders + followUpReminders.length} active task and contact reminders</p>
            </div>
            <span>Due and follow-up dates · local demo only</span>
          </div>
          <div className="task-reminder-items">
            {reminderItems.slice(0, 4).map((item) => (
              <button
                className={`task-reminder-item${item.isOverdue ? ' task-reminder-item-overdue' : ''}`}
                key={`${item.kind}-${item.id}`}
                onClick={() => {
                  if (item.kind === 'task' && item.taskId) {
                    setActiveTab('tasks')
                    setSelectedTaskId(item.taskId)
                  } else {
                    setActiveTab('followups')
                    setSelectedTaskId(null)
                  }
                }}
                type="button"
              >
                <span className="task-reminder-item-kind">
                  {item.isOverdue ? 'OVERDUE' : 'UPCOMING'}
                </span>
                <strong>{item.title}</strong>
                <time>{getTaskDateTime(item.dueAt)}</time>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="task-tabs" role="tablist" aria-label="Task views">
        <button
          aria-selected={activeTab === 'tasks'}
          className={activeTab === 'tasks' ? 'task-tab-active' : ''}
          onClick={() => {
            setActiveTab('tasks')
            setSelectedTaskId(null)
          }}
          role="tab"
          type="button"
        >
          Tasks <span>{store.tasks.length}</span>
        </button>
        <button
          aria-selected={activeTab === 'followups'}
          className={activeTab === 'followups' ? 'task-tab-active' : ''}
          onClick={() => {
            setActiveTab('followups')
            setSelectedTaskId(null)
          }}
          role="tab"
          type="button"
        >
          Follow-up history <span>{store.followUps.length}</span>
        </button>
      </div>

      {activeTab === 'tasks' ? (
        selectedTask ? (
          <TaskDetails
            application={applicationsById.get(selectedTask.applicationId)}
            followUps={taskFollowUps}
            lead={leadsById.get(selectedTask.leadId)}
            now={now}
            onBack={() => setSelectedTaskId(null)}
            onChangeStatus={(status) => handleStatusChange(selectedTask.id, status)}
            onCompleteFollowUp={handleCompleteFollowUp}
            onDelete={() => handleDeleteTask(selectedTask)}
            onEdit={() => {
              setEditingTaskId(selectedTask.id)
              setIsTaskFormOpen(true)
            }}
            onLogFollowUp={() =>
              openFollowUp({
                taskId: selectedTask.id,
                studentId: selectedTask.studentId,
                leadId: selectedTask.leadId,
              })
            }
            student={
              studentsById.get(selectedTask.studentId) ??
              studentsById.get(
                applicationsById.get(selectedTask.applicationId)?.studentId ?? '',
              ) ??
              studentsById.get(
                leadsById.get(selectedTask.leadId)?.conversion?.studentId ?? '',
              )
            }
            task={selectedTask}
          />
        ) : (
          <section aria-label="Task records" className="student-list-panel">
            <div className="student-list-heading task-list-heading">
              <div>
                <h2>Task register</h2>
                <p>
                  {filteredTasks.length === store.tasks.length
                    ? `${store.tasks.length} task records`
                    : `${filteredTasks.length} of ${store.tasks.length} task records`}
                </p>
              </div>
              <span className="student-list-caption">
                Overdue tasks are highlighted for attention
              </span>
            </div>

            <div className="student-filter-row task-filter-row">
              <label>
                <span>Assigned employee</span>
                <select
                  aria-label="Filter tasks by assigned employee"
                  onChange={(event) => setEmployeeFilter(event.target.value)}
                  value={employeeFilter}
                >
                  <option value="">All employees</option>
                  {employeeFilterOptions.map((employee) => <option key={employee}>{employee}</option>)}
                </select>
              </label>
              <label>
                <span>Category</span>
                <select
                  aria-label="Filter tasks by category"
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  value={categoryFilter}
                >
                  <option value="">All categories</option>
                  {taskCategories.map((category) => <option key={category}>{category}</option>)}
                </select>
              </label>
              <label>
                <span>Priority</span>
                <select
                  aria-label="Filter tasks by priority"
                  onChange={(event) => setPriorityFilter(event.target.value)}
                  value={priorityFilter}
                >
                  <option value="">All priorities</option>
                  {taskPriorities.map((priority) => <option key={priority}>{priority}</option>)}
                </select>
              </label>
              <label>
                <span>Status</span>
                <select
                  aria-label="Filter tasks by status"
                  onChange={(event) => setStatusFilter(event.target.value)}
                  value={statusFilter}
                >
                  <option value="">All statuses</option>
                  {taskStatuses.map((status) => <option key={status}>{status}</option>)}
                </select>
              </label>
              <label>
                <span>Related student</span>
                <select
                  aria-label="Filter tasks by related student"
                  onChange={(event) => setStudentFilter(event.target.value)}
                  value={studentFilter}
                >
                  <option value="">All students</option>
                  {related.students.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.fullName} · {student.id}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Due from</span>
                <input
                  aria-label="Filter tasks due from"
                  onChange={(event) => setDateFrom(event.target.value)}
                  type="date"
                  value={dateFrom}
                />
              </label>
              <label>
                <span>Due to</span>
                <input
                  aria-label="Filter tasks due to"
                  onChange={(event) => setDateTo(event.target.value)}
                  type="date"
                  value={dateTo}
                />
              </label>
              {hasTaskFilters && (
                <button className="student-clear-filters" onClick={clearTaskFilters} type="button">
                  Clear filters
                </button>
              )}
            </div>

            <TaskTable
              applicationsById={applicationsById}
              leadsById={leadsById}
              now={now}
              onChangeStatus={handleStatusChange}
              onSelectTask={setSelectedTaskId}
              studentsById={studentsById}
              tasks={filteredTasks}
            />
            <div className="student-table-footnote">
              Sample task records <span>·</span> Due dates shown in local time
            </div>
          </section>
        )
      ) : (
        <section aria-label="Follow-up history" className="student-list-panel">
          <div className="student-list-heading task-list-heading">
            <div>
              <h2>Follow-up history</h2>
              <p>
                {filteredFollowUps.length === store.followUps.length
                  ? `${store.followUps.length} interaction records`
                  : `${filteredFollowUps.length} of ${store.followUps.length} interaction records`}
              </p>
            </div>
            <span className="student-list-caption">
              Mark a next-contact reminder done to clear it from the reminder queue
            </span>
          </div>
          <div className="student-filter-row task-filter-row task-followup-filter-row">
            <label>
              <span>Recorded by</span>
              <select
                aria-label="Filter follow-ups by employee"
                onChange={(event) => setFollowUpEmployeeFilter(event.target.value)}
                value={followUpEmployeeFilter}
              >
                <option value="">All employees</option>
                {employeeFilterOptions.map((employee) => <option key={employee}>{employee}</option>)}
              </select>
            </label>
            <label>
              <span>Related student</span>
              <select
                aria-label="Filter follow-ups by related student"
                onChange={(event) => setFollowUpStudentFilter(event.target.value)}
                value={followUpStudentFilter}
              >
                <option value="">All students</option>
                {related.students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.fullName} · {student.id}
                  </option>
                ))}
              </select>
            </label>
            {(searchQuery || followUpEmployeeFilter || followUpStudentFilter) && (
              <button
                className="student-clear-filters"
                onClick={() => {
                  setFollowUpEmployeeFilter('')
                  setFollowUpStudentFilter('')
                  onSearchQueryChange('')
                }}
                type="button"
              >
                Clear filters
              </button>
            )}
          </div>
          <FollowUpTable
            followUps={filteredFollowUps}
            leadsById={leadsById}
            now={now}
            onComplete={handleCompleteFollowUp}
            studentsById={studentsById}
          />
          <div className="student-table-footnote">
            Synthetic interaction history <span>·</span> Next-contact reminders stay in-app only
          </div>
        </section>
      )}

      <footer className="student-page-footer">
        <span>Pak Euro Links Management System</span>
        <span>Internal use only <span>·</span> Demo environment</span>
      </footer>

      {isTaskFormOpen && (
        <TaskForm
          applications={related.applications}
          initialValues={editingTask ? {
            title: editingTask.title,
            description: editingTask.description,
            category: editingTask.category,
            studentId: editingTask.studentId,
            leadId: editingTask.leadId,
            applicationId: editingTask.applicationId,
            assignedEmployee: editingTask.assignedEmployee,
            priority: editingTask.priority,
            dueAt: editingTask.dueAt,
            status: editingTask.status,
            notes: editingTask.notes,
          } : undefined}
          isEditing={Boolean(editingTask)}
          leads={related.leads}
          onCancel={() => {
            setIsTaskFormOpen(false)
            setEditingTaskId(null)
          }}
          onSave={handleSaveTask}
          students={related.students}
        />
      )}

      {isFollowUpFormOpen && (
        <FollowUpForm
          initialLeadId={followUpPrefill.leadId}
          initialStudentId={followUpPrefill.studentId}
          initialTaskId={followUpPrefill.taskId}
          leads={related.leads}
          onCancel={() => setIsFollowUpFormOpen(false)}
          onSave={handleSaveFollowUp}
          students={related.students}
          tasks={store.tasks}
        />
      )}
    </div>
  )
}

export default TaskManagement
