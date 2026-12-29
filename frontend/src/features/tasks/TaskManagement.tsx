import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  apiClient,
  type ApplicationApiRecord,
  type AssignableEmployeeApiRecord,
  type LeadApiRecord,
  type StudentApiRecord,
  type TaskApiRecord,
} from '../../api/apiClient'
import { useAuth } from '../../auth/AuthContext'
import {
  ArchiveActionButton,
  FavoriteToggleButton,
} from '../../components/WorkspaceBar'
import {
  formatAssignedLabel,
  formatPersonName,
} from '../../components/ui/ownershipLabel'
import {
  formatBadgeLabel,
  getDueDateToneClass,
  getStatusBadgeClass,
} from '../../components/ui/statusTone'
import { useWorkspaceSettings } from '../../settings/WorkspaceSettingsContext'
import './Tasks.css'

type TaskManagementProps = {
  searchQuery?: string
  onSearchQueryChange?: (value: string) => void
  recordToOpen?: { page: string; id: string; token: number } | null
}

type FollowUpRecord = {
  id: string
  taskId: string | null
  studentId: string | null
  leadId: string | null
  interactionType: string
  notes: string
  occurredAt: string
  nextFollowUpAt: string | null
  nextFollowUpCompleted: boolean
  author: { id: string; firstName: string; lastName: string } | null
  student: { id: string; reference: string; fullName: string } | null
  lead: { id: string; reference: string; fullName: string } | null
  task: { id: string; title: string; status: string } | null
}

const VIEWS = [
  { key: 'open', label: 'Open' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'today', label: 'Today' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'completed', label: 'Completed' },
  { key: 'mine', label: 'My tasks' },
  { key: 'team', label: 'Team tasks' },
  { key: 'followups', label: 'Follow-ups' },
] as const

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const
const TASK_STATUSES = ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const
const INTERACTION_TYPES = ['CALL', 'MESSAGE', 'MEETING', 'OTHER'] as const
const DEFAULT_CATEGORIES = [
  'Lead Follow-up',
  'Student Follow-up',
  'Documents',
  'Application',
  'Visa',
  'General',
]

function emptyTaskForm(defaultAssigneeId = '') {
  return {
    title: '',
    category: 'General',
    priority: 'MEDIUM' as TaskApiRecord['priority'],
    status: 'PENDING' as TaskApiRecord['status'],
    dueAt: new Date().toISOString().slice(0, 10),
    assignedEmployeeId: defaultAssigneeId,
    studentId: '',
    leadId: '',
    applicationId: '',
    description: '',
    notes: '',
  }
}

export default function TaskManagement({
  searchQuery = '',
  recordToOpen,
}: TaskManagementProps) {
  const { state } = useAuth()
  const { getActiveOptions, formatDate, formatDateTime } = useWorkspaceSettings()
  const perms = state.user?.permissions ?? []
  const currentUserId = state.user?.id ?? ''
  const isAdmin = state.user?.roles.some((r) => r.key === 'admin') ?? false
  const canManage = isAdmin || perms.includes('tasks.manage')
  const canAssign = isAdmin || perms.includes('tasks.assign')

  const configuredCategories = getActiveOptions('TASK_CATEGORIES')
  const categories = configuredCategories.length > 0 ? configuredCategories : DEFAULT_CATEGORIES

  const [view, setView] = useState<string>('open')
  const [priorityFilter, setPriorityFilter] = useState('')
  const [assigneeFilter, setAssigneeFilter] = useState('')
  const [localSearch, setLocalSearch] = useState(searchQuery)
  const [tasks, setTasks] = useState<TaskApiRecord[]>([])
  const [followUps, setFollowUps] = useState<FollowUpRecord[]>([])
  const [assignableEmployees, setAssignableEmployees] = useState<AssignableEmployeeApiRecord[]>([])
  const [filterEmployees, setFilterEmployees] = useState<AssignableEmployeeApiRecord[]>([])
  const [students, setStudents] = useState<StudentApiRecord[]>([])
  const [leads, setLeads] = useState<LeadApiRecord[]>([])
  const [applications, setApplications] = useState<ApplicationApiRecord[]>([])
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [selected, setSelected] = useState<TaskApiRecord | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const [editingTask, setEditingTask] = useState<TaskApiRecord | null>(null)
  const [initialAssigneeId, setInitialAssigneeId] = useState('')
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(() => emptyTaskForm(currentUserId))

  const [showFollowUpForm, setShowFollowUpForm] = useState(false)
  const [followUpForm, setFollowUpForm] = useState({
    taskId: '',
    studentId: '',
    leadId: '',
    interactionType: 'CALL',
    notes: '',
    nextFollowUpAt: '',
  })

  const [prevSearchQuery, setPrevSearchQuery] = useState(searchQuery)
  if (searchQuery !== prevSearchQuery) {
    setPrevSearchQuery(searchQuery)
    setLocalSearch(searchQuery)
  }

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (view === 'followups') {
        const res = await apiClient.listFollowUps({ page, pageSize: 20 })
        setFollowUps(res.data)
        setTotal(res.pagination.total)
        setTotalPages(Math.max(1, res.pagination.totalPages))
      } else {
        const res = await apiClient.listTasks({
          view,
          priority: priorityFilter || undefined,
          assignedEmployeeId: assigneeFilter || undefined,
          search: localSearch.trim() || undefined,
          page,
          pageSize: 20,
        })
        setTasks(res.data)
        setTotal(res.pagination.total)
        setTotalPages(Math.max(1, res.pagination.totalPages))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Give it another try.')
    } finally {
      setLoading(false)
    }
  }, [view, priorityFilter, assigneeFilter, localSearch, page])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => {
    void apiClient.listAssignableEmployees().then(setFilterEmployees).catch(() => undefined)
  }, [])

  useEffect(() => {
    if (!recordToOpen?.id) return
    void apiClient.getTask(recordToOpen.id).then(setSelected).catch(() => undefined)
  }, [recordToOpen?.id, recordToOpen?.token])

  useEffect(() => {
    if (!selected?.id) return
    void apiClient
      .recordRecentView({
        entityType: 'Task',
        entityId: selected.id,
        label: selected.title,
      })
      .catch(() => undefined)
  }, [selected?.id, selected?.title])

  async function ensurePickerData() {
    const jobs: Promise<void>[] = []
    if (canAssign && assignableEmployees.length === 0) {
      jobs.push(
        apiClient
          .listAssignableEmployees('tasks.assign')
          .then(setAssignableEmployees)
          .catch(() => undefined),
      )
    }
    if (students.length === 0) {
      jobs.push(
        apiClient
          .listStudents({ page: 1, pageSize: 100, sortBy: 'fullName', sortOrder: 'asc' })
          .then((res) => setStudents(res.data))
          .catch(() => undefined),
      )
    }
    if (leads.length === 0) {
      jobs.push(
        apiClient
          .listLeads({ page: 1, pageSize: 100, sortBy: 'fullName', sortOrder: 'asc' })
          .then((res) => setLeads(res.data))
          .catch(() => undefined),
      )
    }
    if (applications.length === 0) {
      jobs.push(
        apiClient
          .listApplications({ page: 1, pageSize: 100 })
          .then((res) => setApplications(res.data))
          .catch(() => undefined),
      )
    }
    await Promise.all(jobs)
  }

  async function openCreate() {
    setEditingTaskId(null)
    setEditingTask(null)
    setInitialAssigneeId(currentUserId)
    setForm(emptyTaskForm(currentUserId))
    setShowForm(true)
    await ensurePickerData()
  }

  async function openEdit(task: TaskApiRecord) {
    setEditingTaskId(task.id)
    setEditingTask(task)
    const currentAssigneeId = task.assignedEmployeeId ?? ''
    setInitialAssigneeId(currentAssigneeId)
    setForm({
      title: task.title,
      category: task.category,
      priority: task.priority,
      status: task.status,
      dueAt: task.dueAt.slice(0, 10),
      assignedEmployeeId: currentAssigneeId,
      studentId: task.studentId ?? '',
      leadId: task.leadId ?? '',
      applicationId: task.applicationId ?? '',
      description: task.description ?? '',
      notes: task.notes ?? '',
    })
    setShowForm(true)
    await ensurePickerData()
  }

  async function openDetails(task: TaskApiRecord) {
    setSelected(task)
    try {
      const fresh = await apiClient.getTask(task.id)
      setSelected(fresh)
    } catch {
      // keep existing task summary visible
    }
  }

  async function openLogFollowUp(prefillTask?: TaskApiRecord) {
    setFollowUpForm({
      taskId: prefillTask?.id ?? '',
      studentId: prefillTask?.studentId ?? '',
      leadId: prefillTask?.leadId ?? '',
      interactionType: 'CALL',
      notes: '',
      nextFollowUpAt: '',
    })
    setShowFollowUpForm(true)
    await ensurePickerData()
  }

  async function handleSaveTask(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const payload: Record<string, unknown> = {
        title: form.title.trim(),
        category: form.category,
        priority: form.priority,
        dueAt: form.dueAt,
        description: form.description.trim() || null,
        notes: form.notes.trim() || null,
        studentId: form.studentId || null,
        leadId: form.leadId || null,
        applicationId: form.applicationId || null,
        ...(editingTaskId
          ? {
              status: form.status,
              ...(canAssign && form.assignedEmployeeId !== initialAssigneeId
                ? { assignedEmployeeId: form.assignedEmployeeId || null }
                : {}),
            }
          : {
              assignedEmployeeId: canAssign
                ? form.assignedEmployeeId || null
                : currentUserId || null,
            }),
      }
      if (editingTaskId) {
        const updated = await apiClient.updateTask(editingTaskId, payload)
        setSelected(updated)
        setNotice('Task updated.')
      } else {
        await apiClient.createTask(payload)
        setNotice('Task created.')
      }
      setShowForm(false)
      setEditingTaskId(null)
      setEditingTask(null)
      setForm(emptyTaskForm(currentUserId))
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save task.')
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveFollowUp(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiClient.createFollowUp({
        taskId: followUpForm.taskId || undefined,
        studentId: followUpForm.studentId || undefined,
        leadId: followUpForm.leadId || undefined,
        interactionType: followUpForm.interactionType,
        notes: followUpForm.notes.trim(),
        nextFollowUpAt: followUpForm.nextFollowUpAt || undefined,
      })
      setShowFollowUpForm(false)
      setNotice('Follow-up recorded.')
      if (selected && followUpForm.taskId === selected.id) {
        const fresh = await apiClient.getTask(selected.id)
        setSelected(fresh)
      }
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not log follow-up.')
    } finally {
      setSaving(false)
    }
  }

  async function handleComplete(task: TaskApiRecord) {
    setError('')
    setNotice('')
    try {
      const updated = await apiClient.completeTask(task.id)
      if (selected?.id === task.id) setSelected(updated)
      setNotice('Marked complete.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete task.')
    }
  }

  return (
    <div className="pel-module-shell">
      <header className="leads-header">
        <div>
          <p className="pel-panel-eyebrow">DAILY EXECUTION</p>
          <h1>My Tasks</h1>
          <p>Stay on top of overdue follow-ups, today’s checklist, and what’s up next.</p>
        </div>
        <div className="leads-header-actions">
          <button className="pel-secondary-action" onClick={() => void load()} type="button">Refresh</button>
          {canManage && (
            <>
              <button className="pel-secondary-action" onClick={() => void openLogFollowUp()} type="button">
                + Log follow-up
              </button>
              <button className="pel-primary-action" onClick={() => void openCreate()} type="button">
                + New task
              </button>
            </>
          )}
        </div>
      </header>

      {error && <div className="pel-inline-alert is-error" role="alert">{error}</div>}
      {notice && <div className="pel-inline-alert is-success" role="status">{notice}</div>}

      <div className="pel-tab-row" role="tablist" aria-label="Task views">
        {VIEWS.map((tab) => (
          <button
            aria-selected={view === tab.key}
            className={`pel-tab-btn${view === tab.key ? ' is-active' : ''}`}
            key={tab.key}
            onClick={() => {
              setView(tab.key)
              setPage(1)
            }}
            role="tab"
            type="button"
          >
            {tab.label}
          </button>
        ))}
      </div>

      {view !== 'followups' && (
        <>
          <section className="pel-filter-bar">
          <input
            aria-label="Search tasks"
            onChange={(e) => {
              setPage(1)
              setLocalSearch(e.target.value)
            }}
            placeholder="Search task title, student, enquiry..."
            type="search"
            value={localSearch}
          />
          <select
            aria-label="Filter by priority"
            onChange={(e) => {
              setPage(1)
              setPriorityFilter(e.target.value)
            }}
            value={priorityFilter}
          >
            <option value="">All priorities</option>
            {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <select
            aria-label="Filter by assigned employee"
            onChange={(e) => {
              setPage(1)
              setAssigneeFilter(e.target.value)
            }}
            value={assigneeFilter}
          >
            <option value="">All assignees</option>
            {currentUserId && (
              <option value={currentUserId}>Assigned to me</option>
            )}
            {filterEmployees
              .filter((emp) => emp.id !== currentUserId)
              .map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.firstName} {emp.lastName}
                </option>
              ))}
          </select>
        </section>
        </>
      )}

      <section className="pel-table-card">
        {loading ? (
          <div className="pel-empty-state"><strong>Loading {view === 'followups' ? 'follow-ups' : 'tasks'}…</strong></div>
        ) : view === 'followups' ? (
          followUps.length === 0 ? (
            <div className="pel-empty-state">
              <strong>No follow-ups logged yet</strong>
              <p>Log a call, message, or meeting to keep everyone in the loop.</p>
            </div>
          ) : (
            <>
              <div className="pel-table-wrap">
                <table className="pel-data-table">
                  <thead>
                    <tr>
                      <th>Type</th>
                      <th>Summary</th>
                      <th>Linked record</th>
                      <th>Author</th>
                      <th>Occurred</th>
                      <th>Next follow-up</th>
                    </tr>
                  </thead>
                  <tbody>
                    {followUps.map((item) => (
                      <tr key={item.id}>
                        <td><span className={getStatusBadgeClass(item.interactionType)}>{item.interactionType}</span></td>
                        <td><strong>{item.notes}</strong></td>
                        <td>
                          {item.student?.fullName ??
                            item.lead?.fullName ??
                            item.task?.title ??
                            '—'}
                        </td>
                        <td>{item.author ? `${item.author.firstName} ${item.author.lastName}` : 'System'}</td>
                        <td>{formatDateTime(item.occurredAt)}</td>
                        <td>{item.nextFollowUpAt ? formatDate(item.nextFollowUpAt) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <footer className="pel-pagination">
                <span>{total} follow-up{total === 1 ? '' : 's'}</span>
                <div>
                  <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} type="button">Previous</button>
                  <span>Page {page} of {totalPages}</span>
                  <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} type="button">Next</button>
                </div>
              </footer>
            </>
          )
        ) : tasks.length === 0 ? (
          <div className="pel-empty-state">
            <strong>You’re all caught up</strong>
            <p>No tasks match this view right now — enjoy the calm.</p>
          </div>
        ) : (
          <>
            <div className="pel-table-wrap">
              <table className="pel-data-table">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Linked record</th>
                    <th>Assignee</th>
                    <th>Priority</th>
                    <th>Due</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((task) => {
                    const linked =
                      task.student?.fullName ??
                      task.lead?.fullName ??
                      task.application?.reference ??
                      '—'
                    return (
                      <tr key={task.id}>
                        <td>
                          <strong>{task.title}</strong>
                          <small>{task.category}</small>
                        </td>
                        <td>{linked}</td>
                        <td>
                          <strong>
                            {formatAssignedLabel(
                              task.assignedEmployeeId,
                              task.assignedEmployee,
                              currentUserId,
                            )}
                          </strong>
                          <small>
                            Created by {formatPersonName(task.createdBy, 'System')}
                          </small>
                        </td>
                        <td><span className={getStatusBadgeClass(task.priority)}>{task.priority}</span></td>
                        <td>
                          {(() => {
                            const dueTone = getDueDateToneClass(
                              task.dueAt,
                              task.status === 'COMPLETED' || task.status === 'CANCELLED',
                            )
                            return dueTone ? (
                              <span className={dueTone}>{formatDate(task.dueAt)}</span>
                            ) : (
                              formatDate(task.dueAt)
                            )
                          })()}
                        </td>
                        <td>
                          <span className={getStatusBadgeClass(task.status)}>
                            {formatBadgeLabel(task.status)}
                          </span>
                        </td>
                        <td>
                          <button className="pel-link-btn" onClick={() => void openDetails(task)} type="button">
                            Details
                          </button>
                          {canManage && (
                            <button className="pel-link-btn" onClick={() => void openEdit(task)} type="button">
                              Edit
                            </button>
                          )}
                          {canManage && task.status !== 'COMPLETED' && (
                            <button
                              className="pel-link-btn"
                              onClick={() => void handleComplete(task)}
                              type="button"
                            >
                              Complete
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <footer className="pel-pagination">
              <span>{total} task{total === 1 ? '' : 's'}</span>
              <div>
                <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} type="button">Previous</button>
                <span>Page {page} of {totalPages}</span>
                <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} type="button">Next</button>
              </div>
            </footer>
          </>
        )}
      </section>

      {selected && (
        <div className="pel-modal-backdrop" role="dialog" aria-modal="true" aria-label={selected.title}>
          <div className="pel-modal-panel pel-modal-lg">
            <div className="pel-modal-header">
              <div>
                <p className="pel-panel-eyebrow">{selected.category}</p>
                <h2>{selected.title}</h2>
                <p>Due {formatDate(selected.dueAt)} · {selected.priority} · {selected.status.replaceAll('_', ' ')}</p>
              </div>
              <button className="pel-icon-button" onClick={() => setSelected(null)} type="button">×</button>
            </div>
            <div className="pel-detail-grid">
              <div>
                <span>Assigned to</span>
                <strong>
                  {formatAssignedLabel(
                    selected.assignedEmployeeId,
                    selected.assignedEmployee,
                    currentUserId,
                  )}
                </strong>
              </div>
              <div>
                <span>Created by</span>
                <strong>{formatPersonName(selected.createdBy, 'System')}</strong>
              </div>
              <div><span>Student</span><strong>{selected.student ? `${selected.student.fullName} (${selected.student.reference})` : '—'}</strong></div>
              <div><span>Enquiry</span><strong>{selected.lead ? `${selected.lead.fullName} (${selected.lead.reference})` : '—'}</strong></div>
              <div><span>Application</span><strong>{selected.application ? `${selected.application.reference} — ${selected.application.university}` : '—'}</strong></div>
            </div>
            {selected.description && <p className="pel-note-box">{selected.description}</p>}
            {selected.notes && <p className="pel-note-box">{selected.notes}</p>}
            <div className="pel-modal-actions">
              <FavoriteToggleButton
                entityId={selected.id}
                entityType="Task"
                label={selected.title}
              />
              {canManage && (
                <>
                  <button className="pel-secondary-action" onClick={() => void openEdit(selected)} type="button">
                    Edit task
                  </button>
                  <button className="pel-secondary-action" onClick={() => void openLogFollowUp(selected)} type="button">
                    Log follow-up
                  </button>
                  {selected.status !== 'COMPLETED' && (
                    <button className="pel-primary-action" onClick={() => void handleComplete(selected)} type="button">
                      Mark complete
                    </button>
                  )}
                  <ArchiveActionButton
                    entityId={selected.id}
                    entityType="task"
                    label={selected.title}
                    onArchived={() => {
                      setNotice(`Archived "${selected.title}".`)
                      setSelected(null)
                      void load()
                    }}
                  />
                </>
              )}
            </div>
            <div className="pel-history-list">
              <h3>Follow-ups ({selected.followUps.length})</h3>
              {selected.followUps.length === 0 ? (
                <p className="pel-muted-note">No follow-ups recorded for this task yet.</p>
              ) : (
                <ul>
                  {selected.followUps.map((f) => (
                    <li key={f.id}>
                      <strong>{f.interactionType} · {f.author ? `${f.author.firstName} ${f.author.lastName}` : 'System'}</strong>
                      <p>{f.notes}</p>
                      <small>
                        {formatDateTime(f.occurredAt)}
                        {f.nextFollowUpAt ? ` · Next: ${formatDate(f.nextFollowUpAt)}` : ''}
                      </small>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="pel-history-list">
              <h3>Status history</h3>
              {selected.statusHistory.length === 0 ? (
                <p className="pel-muted-note">No status changes yet.</p>
              ) : (
                <ul>
                  {selected.statusHistory.map((h) => (
                    <li key={h.id}>
                      <strong>{h.status.replaceAll('_', ' ')}</strong>
                      {h.note && <p>{h.note}</p>}
                      <small>
                        {h.changedBy ? `${h.changedBy.firstName} ${h.changedBy.lastName} · ` : ''}
                        {formatDateTime(h.changedAt)}
                      </small>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {showForm && (
        <div className="pel-modal-backdrop" role="dialog" aria-modal="true" aria-label={editingTaskId ? 'Edit task' : 'New task'}>
          <form className="pel-modal-panel pel-modal-lg" onSubmit={handleSaveTask}>
            <div className="pel-modal-header">
              <h2>{editingTaskId ? 'Edit task' : 'New task'}</h2>
              <button className="pel-icon-button" onClick={() => setShowForm(false)} type="button">×</button>
            </div>
            <div className="pel-form-grid">
              <label className="pel-field pel-field-full">
                <span>Title *</span>
                <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </label>
              <label className="pel-field">
                <span>Category</span>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {form.category && !categories.includes(form.category) && (
                    <option value={form.category}>{form.category}</option>
                  )}
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="pel-field">
                <span>Priority</span>
                <select
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value as TaskApiRecord['priority'] })}
                >
                  {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </label>
              {editingTaskId && (
                <label className="pel-field">
                  <span>Status</span>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as TaskApiRecord['status'] })}
                  >
                    {TASK_STATUSES.map((s) => <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>)}
                  </select>
                </label>
              )}
              <label className="pel-field">
                <span>Due date *</span>
                <input required type="date" value={form.dueAt} onChange={(e) => setForm({ ...form, dueAt: e.target.value })} />
              </label>
              <label className="pel-field">
                <span>Assigned to</span>
                {canAssign ? (
                  <select
                    aria-label="Assigned to"
                    value={form.assignedEmployeeId}
                    onChange={(e) => setForm({ ...form, assignedEmployeeId: e.target.value })}
                  >
                    <option value="">Unassigned</option>
                    {currentUserId && state.user && (
                      <option value={currentUserId}>
                        {state.user.firstName} {state.user.lastName} (you)
                      </option>
                    )}
                    {assignableEmployees
                      .filter((emp) => emp.status === 'ACTIVE' && emp.id !== currentUserId)
                      .map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.firstName} {emp.lastName}
                        </option>
                      ))}
                    {editingTask?.assignedEmployeeId &&
                      editingTask.assignedEmployeeId !== currentUserId &&
                      !assignableEmployees.some(
                        (emp) => emp.id === editingTask.assignedEmployeeId,
                      ) && (
                        <option value={editingTask.assignedEmployeeId}>
                          {formatPersonName(editingTask.assignedEmployee, 'Current assignee')}
                        </option>
                      )}
                  </select>
                ) : (
                  <input
                    aria-readonly="true"
                    readOnly
                    value={
                      editingTask
                        ? formatAssignedLabel(
                            editingTask.assignedEmployeeId,
                            editingTask.assignedEmployee,
                            currentUserId,
                          )
                        : 'Assigned to you'
                    }
                  />
                )}
              </label>
              <label className="pel-field">
                <span>Link student</span>
                <select value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })}>
                  <option value="">None</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>{s.fullName} ({s.reference})</option>
                  ))}
                </select>
              </label>
              <label className="pel-field">
                <span>Link enquiry</span>
                <select value={form.leadId} onChange={(e) => setForm({ ...form, leadId: e.target.value })}>
                  <option value="">None</option>
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>{l.fullName} ({l.reference})</option>
                  ))}
                </select>
              </label>
              <label className="pel-field">
                <span>Link application</span>
                <select value={form.applicationId} onChange={(e) => setForm({ ...form, applicationId: e.target.value })}>
                  <option value="">None</option>
                  {applications.map((a) => (
                    <option key={a.id} value={a.id}>{a.reference} — {a.university}</option>
                  ))}
                </select>
              </label>
              <label className="pel-field pel-field-full">
                <span>Description</span>
                <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </label>
              <label className="pel-field pel-field-full">
                <span>Notes</span>
                <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </label>
            </div>
            <div className="pel-modal-actions">
              <button className="pel-secondary-action" onClick={() => setShowForm(false)} type="button">Cancel</button>
              <button className="pel-primary-action" disabled={saving} type="submit">
                {saving ? 'Saving…' : editingTaskId ? 'Save changes' : 'Create task'}
              </button>
            </div>
          </form>
        </div>
      )}

      {showFollowUpForm && (
        <div className="pel-modal-backdrop" role="dialog" aria-modal="true" aria-label="Log follow-up">
          <form className="pel-modal-panel" onSubmit={handleSaveFollowUp}>
            <div className="pel-modal-header">
              <h2>Log follow-up</h2>
              <button className="pel-icon-button" onClick={() => setShowFollowUpForm(false)} type="button">×</button>
            </div>
            <div className="pel-form-grid">
              <label className="pel-field">
                <span>Interaction type</span>
                <select
                  value={followUpForm.interactionType}
                  onChange={(e) => setFollowUpForm({ ...followUpForm, interactionType: e.target.value })}
                >
                  {INTERACTION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <label className="pel-field">
                <span>Next follow-up date</span>
                <input
                  type="date"
                  value={followUpForm.nextFollowUpAt}
                  onChange={(e) => setFollowUpForm({ ...followUpForm, nextFollowUpAt: e.target.value })}
                />
              </label>
              <label className="pel-field">
                <span>Student (optional)</span>
                <select
                  value={followUpForm.studentId}
                  onChange={(e) => setFollowUpForm({ ...followUpForm, studentId: e.target.value })}
                >
                  <option value="">None</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>{s.fullName} ({s.reference})</option>
                  ))}
                </select>
              </label>
              <label className="pel-field">
                <span>Enquiry (optional)</span>
                <select
                  value={followUpForm.leadId}
                  onChange={(e) => setFollowUpForm({ ...followUpForm, leadId: e.target.value })}
                >
                  <option value="">None</option>
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>{l.fullName} ({l.reference})</option>
                  ))}
                </select>
              </label>
              <label className="pel-field pel-field-full">
                <span>Notes *</span>
                <textarea
                  required
                  rows={3}
                  placeholder="Summary of call, message, or meeting..."
                  value={followUpForm.notes}
                  onChange={(e) => setFollowUpForm({ ...followUpForm, notes: e.target.value })}
                />
              </label>
            </div>
            <div className="pel-modal-actions">
              <button className="pel-secondary-action" onClick={() => setShowFollowUpForm(false)} type="button">Cancel</button>
              <button className="pel-primary-action" disabled={saving} type="submit">
                {saving ? 'Saving…' : 'Save follow-up'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
