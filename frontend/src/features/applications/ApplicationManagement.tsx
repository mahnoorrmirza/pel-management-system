import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  apiClient,
  type ApplicationApiRecord,
  type AssignableEmployeeApiRecord,
  type StudentApiRecord,
} from '../../api/apiClient'
import { useAuth } from '../../auth/AuthContext'
import { formatAssignedLabel } from '../../components/ui/ownershipLabel'
import {
  ArchiveActionButton,
  FavoriteToggleButton,
} from '../../components/WorkspaceBar'
import { getStatusBadgeClass } from '../../components/ui/statusTone'
import { useWorkspaceSettings } from '../../settings/WorkspaceSettingsContext'
import './Applications.css'

type ApplicationManagementProps = {
  searchQuery?: string
  onSearchQueryChange?: (value: string) => void
  recordToOpen?: { page: string; id: string; token: number } | null
}

type DeadlineDraft = {
  label: string
  dueDate: string
}

const DEFAULT_APP_STATUSES = [
  'Draft',
  'Documents Pending',
  'Submitted',
  'Under Review',
  'Conditional Offer',
  'Unconditional Offer',
  'Rejected',
  'Withdrawn',
]

const VISA_STATUSES = [
  { value: 'NOT_STARTED', label: 'Not started' },
  { value: 'DOCUMENTS_PENDING', label: 'Documents pending' },
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'INTERVIEW', label: 'Interview' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REFUSED', label: 'Refused' },
]

const EMPTY_FORM = {
  studentId: '',
  country: 'United Kingdom',
  university: '',
  program: '',
  intake: 'September 2027',
  status: 'Draft',
  visaStatus: 'NOT_STARTED',
  assignedEmployeeId: '',
  offerDetails: '',
  submissionDate: '',
  notes: '',
  deadlines: [] as DeadlineDraft[],
}

export default function ApplicationManagement({
  searchQuery = '',
  recordToOpen,
}: ApplicationManagementProps) {
  const { state } = useAuth()
  const { getActiveOptions, formatDate, formatDateTime } = useWorkspaceSettings()
  const perms = state.user?.permissions ?? []
  const isAdmin = state.user?.roles.some((r) => r.key === 'admin') ?? false
  const canManage = isAdmin || perms.includes('applications.manage')
  const canAssign = isAdmin || perms.includes('applications.assign')

  const configuredStatuses = getActiveOptions('APPLICATION_STATUSES')
  const appStatuses = configuredStatuses.length > 0 ? configuredStatuses : DEFAULT_APP_STATUSES
  const countryOptions = getActiveOptions('COUNTRIES')
  const universityOptions = getActiveOptions('UNIVERSITIES')
  const intakeOptions = getActiveOptions('INTAKES')

  const [applications, setApplications] = useState<ApplicationApiRecord[]>([])
  const [students, setStudents] = useState<StudentApiRecord[]>([])
  const [employees, setEmployees] = useState<AssignableEmployeeApiRecord[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [localSearch, setLocalSearch] = useState(searchQuery)
  const [statusFilter, setStatusFilter] = useState('')
  const [visaFilter, setVisaFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [selected, setSelected] = useState<ApplicationApiRecord | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [updateText, setUpdateText] = useState('')

  const [prevSearchQuery, setPrevSearchQuery] = useState(searchQuery)
  if (searchQuery !== prevSearchQuery) {
    setPrevSearchQuery(searchQuery)
    setLocalSearch(searchQuery)
  }

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiClient.listApplications({
        page,
        pageSize: 15,
        search: localSearch.trim() || undefined,
        status: statusFilter || undefined,
        visaStatus: visaFilter || undefined,
      })
      setApplications(res.data)
      setTotal(res.pagination.total)
      setTotalPages(Math.max(1, res.pagination.totalPages))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Give it another try.')
    } finally {
      setLoading(false)
    }
  }, [page, localSearch, statusFilter, visaFilter])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => {
    if (!recordToOpen?.id) return
    void apiClient.getApplication(recordToOpen.id).then(setSelected).catch(() => undefined)
  }, [recordToOpen?.id, recordToOpen?.token])

  useEffect(() => {
    if (!selected?.id) return
    void apiClient
      .recordRecentView({
        entityType: 'Application',
        entityId: selected.id,
        label: selected.university,
      })
      .catch(() => undefined)
  }, [selected?.id, selected?.university])

  async function ensurePickerData() {
    const tasks: Promise<void>[] = []
    if (students.length === 0) {
      tasks.push(
        apiClient
          .listStudents({ page: 1, pageSize: 100, sortBy: 'fullName', sortOrder: 'asc' })
          .then((res) => setStudents(res.data))
          .catch(() => undefined),
      )
    }
    if (canAssign && employees.length === 0) {
      tasks.push(
        apiClient
          .listAssignableEmployees('applications.assign')
          .then(setEmployees)
          .catch(() => undefined),
      )
    }
    await Promise.all(tasks)
  }

  function openCreate() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setShowForm(true)
    void ensurePickerData()
  }

  function openEdit(app: ApplicationApiRecord) {
    setEditingId(app.id)
    setForm({
      studentId: app.studentId,
      country: app.country,
      university: app.university,
      program: app.program,
      intake: app.intake,
      status: app.status,
      visaStatus: app.visaStatus,
      assignedEmployeeId: app.assignedEmployeeId ?? '',
      offerDetails: app.offerDetails ?? '',
      submissionDate: app.submissionDate ? app.submissionDate.slice(0, 10) : '',
      notes: app.notes ?? '',
      deadlines: app.deadlines.map((d) => ({
        label: d.label,
        dueDate: d.dueDate.slice(0, 10),
      })),
    })
    setShowForm(true)
    void ensurePickerData()
  }

  function addDeadlineRow() {
    setForm((prev) => ({
      ...prev,
      deadlines: [...prev.deadlines, { label: '', dueDate: '' }],
    }))
  }

  function updateDeadlineRow(index: number, patch: Partial<DeadlineDraft>) {
    setForm((prev) => ({
      ...prev,
      deadlines: prev.deadlines.map((row, idx) =>
        idx === index ? { ...row, ...patch } : row,
      ),
    }))
  }

  function removeDeadlineRow(index: number) {
    setForm((prev) => ({
      ...prev,
      deadlines: prev.deadlines.filter((_, idx) => idx !== index),
    }))
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const cleanedDeadlines = form.deadlines
        .map((d) => ({ label: d.label.trim(), dueDate: d.dueDate }))
        .filter((d) => d.label && d.dueDate)

      const payload: Record<string, unknown> = {
        country: form.country,
        university: form.university,
        program: form.program,
        intake: form.intake,
        status: form.status,
        visaStatus: form.visaStatus,
        offerDetails: form.offerDetails || null,
        submissionDate: form.submissionDate || null,
        notes: form.notes || null,
        deadlines: cleanedDeadlines,
        ...(canAssign ? { assignedEmployeeId: form.assignedEmployeeId || null } : {}),
      }

      const saved = editingId
        ? await apiClient.updateApplication(editingId, payload)
        : await apiClient.createApplication({ ...payload, studentId: form.studentId })

      setShowForm(false)
      setSelected(saved)
      setNotice('Changes saved.')
      try {
        await load()
      } catch {
        setError(
          'Application was saved, but the list could not refresh. Refresh the page before submitting again.',
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save application.')
    } finally {
      setSaving(false)
    }
  }

  async function handleAddUpdate(event: FormEvent) {
    event.preventDefault()
    if (!selected || !updateText.trim()) return
    setSaving(true)
    try {
      const updated = await apiClient.addApplicationUpdate(selected.id, updateText.trim())
      setSelected(updated)
      setUpdateText('')
      setNotice('Update posted.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add update.')
    } finally {
      setSaving(false)
    }
  }

  const visaLabel = (value: string) =>
    VISA_STATUSES.find((v) => v.value === value)?.label ?? value

  return (
    <div className="pel-module-shell">
      <header className="leads-header">
        <div>
          <p className="pel-panel-eyebrow">ADMISSIONS &amp; VISA</p>
          <h1>Applications</h1>
          <p>Follow university applications, deadlines, offers, and visa steps without missing a beat.</p>
        </div>
        <div className="leads-header-actions">
          <button className="pel-secondary-action" onClick={() => void load()} type="button">
            Refresh
          </button>
          {canManage && (
            <button className="pel-primary-action" onClick={openCreate} type="button">
              + New application
            </button>
          )}
        </div>
      </header>

      {error && <div className="pel-inline-alert is-error" role="alert">{error}</div>}
      {notice && <div className="pel-inline-alert is-success" role="status">{notice}</div>}

      <section className="pel-filter-bar">
        <input
          aria-label="Search applications"
          onChange={(e) => {
            setPage(1)
            setLocalSearch(e.target.value)
          }}
          placeholder="Search student, university, program, ref..."
          type="search"
          value={localSearch}
        />
        <select
          aria-label="Filter by status"
          onChange={(e) => {
            setPage(1)
            setStatusFilter(e.target.value)
          }}
          value={statusFilter}
        >
          <option value="">All statuses</option>
          {appStatuses.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select
          aria-label="Filter by visa status"
          onChange={(e) => {
            setPage(1)
            setVisaFilter(e.target.value)
          }}
          value={visaFilter}
        >
          <option value="">All visa stages</option>
          {VISA_STATUSES.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
        </select>
      </section>

      <section className="pel-table-card">
        {loading ? (
          <div className="pel-empty-state"><strong>Loading applications…</strong></div>
        ) : error && applications.length === 0 ? (
          <div className="pel-empty-state">
            <strong>Unable to load applications</strong>
            <p>Your application records were not cleared. Please retry in a moment.</p>
            <button className="pel-secondary-action" onClick={() => void load()} type="button">
              Retry
            </button>
          </div>
        ) : applications.length === 0 ? (
          <div className="pel-empty-state">
            <strong>No applications here yet</strong>
            <p>Add an application for a student to start tracking admissions progress.</p>
          </div>
        ) : (
          <>
            <div className="pel-table-wrap">
              <table className="pel-data-table">
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Student</th>
                    <th>University &amp; Program</th>
                    <th>Intake</th>
                    <th>Status</th>
                    <th>Visa</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {applications.map((app) => (
                    <tr key={app.id}>
                      <td><code>{app.reference}</code></td>
                      <td>
                        <strong>{app.student.fullName}</strong>
                        <small>{app.student.reference}</small>
                      </td>
                      <td>
                        <strong>{app.university}</strong>
                        <small>{app.program} · {app.country}</small>
                      </td>
                      <td>{app.intake}</td>
                      <td><span className={getStatusBadgeClass(app.status)}>{app.status}</span></td>
                      <td><span className={getStatusBadgeClass(app.visaStatus)}>{visaLabel(app.visaStatus)}</span></td>
                      <td>
                        <button className="pel-link-btn" onClick={() => setSelected(app)} type="button">View</button>
                        {canManage && (
                          <button className="pel-link-btn" onClick={() => openEdit(app)} type="button">Edit</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <footer className="pel-pagination">
              <span>{total} application{total === 1 ? '' : 's'}</span>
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
        <div className="pel-modal-backdrop" role="dialog" aria-modal="true" aria-label={selected.university}>
          <div className="pel-modal-panel pel-modal-lg">
            <div className="pel-modal-header">
              <div>
                <p className="pel-panel-eyebrow">{selected.reference}</p>
                <h2>{selected.university} — {selected.program}</h2>
                <p>{selected.student.fullName} ({selected.student.reference}) · {selected.country}</p>
              </div>
              <button className="pel-icon-button" onClick={() => setSelected(null)} type="button">×</button>
            </div>
            <div className="pel-detail-grid">
              <div><span>Intake</span><strong>{selected.intake}</strong></div>
              <div>
                <span>Status</span>
                <strong>
                  <span className={getStatusBadgeClass(selected.status)}>{selected.status}</span>
                </strong>
              </div>
              <div>
                <span>Visa progress</span>
                <strong>
                  <span className={getStatusBadgeClass(selected.visaStatus)}>{visaLabel(selected.visaStatus)}</span>
                </strong>
              </div>
              <div><span>Submission date</span><strong>{formatDate(selected.submissionDate)}</strong></div>
              <div><span>Offer details</span><strong>{selected.offerDetails || '—'}</strong></div>
              <div>
                <span>Assigned employee</span>
                <strong>
                  {formatAssignedLabel(
                    selected.assignedEmployeeId,
                    selected.assignedEmployee,
                    state.user?.id,
                  )}
                </strong>
              </div>
            </div>

            <div className="pel-history-list">
              <h3>Deadlines ({selected.deadlines.length})</h3>
              {selected.deadlines.length === 0 ? (
                <p className="pel-muted-note">No deadlines set.</p>
              ) : (
                <ul>
                  {selected.deadlines.map((d) => (
                    <li key={d.id}>
                      <strong>{d.label}</strong>
                      <small>{formatDate(d.dueDate)}</small>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {selected.notes && <p className="pel-note-box">{selected.notes}</p>}
            <div className="pel-modal-actions">
              <FavoriteToggleButton
                entityId={selected.id}
                entityType="Application"
                label={selected.university}
              />
              {canManage && (
                <>
                  <button className="pel-secondary-action" onClick={() => openEdit(selected)} type="button">
                    Edit application
                  </button>
                  <ArchiveActionButton
                    entityId={selected.id}
                    entityType="application"
                    label={`${selected.university} (${selected.reference})`}
                    onArchived={() => {
                      setNotice(`"${selected.reference}" moved to Trash. You can restore it from Settings → Trash.`)
                      setSelected(null)
                      void load()
                    }}
                  />
                </>
              )}
            </div>
            {canManage && (
              <form className="pel-inline-form" onSubmit={handleAddUpdate}>
                <h3>Add progress update</h3>
                <textarea
                  onChange={(e) => setUpdateText(e.target.value)}
                  placeholder="CAS received, interview scheduled, fee paid..."
                  required
                  rows={2}
                  value={updateText}
                />
                <button className="pel-primary-action" disabled={saving} type="submit">Post update</button>
              </form>
            )}
            <div className="pel-history-list">
              <h3>Updates</h3>
              {selected.updates.length === 0 ? (
                <p className="pel-muted-note">No progress updates yet.</p>
              ) : (
                <ul>
                  {selected.updates.map((u) => (
                    <li key={u.id}>
                      <strong>{u.createdBy ? `${u.createdBy.firstName} ${u.createdBy.lastName}` : 'System'}</strong>
                      <p>{u.text}</p>
                      <small>{formatDateTime(u.createdAt)}</small>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="pel-history-list">
              <h3>Status history</h3>
              {selected.statusHistory.length === 0 ? (
                <p className="pel-muted-note">No status changes recorded yet.</p>
              ) : (
                <ul>
                  {selected.statusHistory.map((h) => (
                    <li key={h.id}>
                      <strong>{h.status}</strong>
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
        <div className="pel-modal-backdrop" role="dialog" aria-modal="true" aria-label={editingId ? 'Edit application' : 'New application'}>
          <form className="pel-modal-panel pel-modal-lg" onSubmit={handleSave}>
            <div className="pel-modal-header">
              <h2>{editingId ? 'Edit application' : 'New application'}</h2>
              <button className="pel-icon-button" onClick={() => setShowForm(false)} type="button">×</button>
            </div>
            <div className="pel-form-grid">
              {!editingId && (
                <label className="pel-field pel-field-full">
                  <span>Student *</span>
                  <select required value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })}>
                    <option value="">Select a student…</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>{s.fullName} ({s.reference})</option>
                    ))}
                  </select>
                </label>
              )}
              <label className="pel-field">
                <span>Country *</span>
                <input
                  list="pel-country-options"
                  required
                  value={form.country}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                />
                <datalist id="pel-country-options">
                  {countryOptions.map((c) => <option key={c} value={c} />)}
                </datalist>
              </label>
              <label className="pel-field">
                <span>University *</span>
                <input
                  list="pel-university-options"
                  required
                  value={form.university}
                  onChange={(e) => setForm({ ...form, university: e.target.value })}
                />
                <datalist id="pel-university-options">
                  {universityOptions.map((u) => <option key={u} value={u} />)}
                </datalist>
              </label>
              <label className="pel-field">
                <span>Program *</span>
                <input required value={form.program} onChange={(e) => setForm({ ...form, program: e.target.value })} />
              </label>
              <label className="pel-field">
                <span>Intake *</span>
                <input
                  list="pel-intake-options"
                  required
                  value={form.intake}
                  onChange={(e) => setForm({ ...form, intake: e.target.value })}
                />
                <datalist id="pel-intake-options">
                  {intakeOptions.map((i) => <option key={i} value={i} />)}
                </datalist>
              </label>
              <label className="pel-field">
                <span>Application status</span>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  {form.status && !appStatuses.includes(form.status) && (
                    <option value={form.status}>{form.status}</option>
                  )}
                  {appStatuses.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label className="pel-field">
                <span>Visa status</span>
                <select value={form.visaStatus} onChange={(e) => setForm({ ...form, visaStatus: e.target.value })}>
                  {VISA_STATUSES.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
                </select>
              </label>
              <label className="pel-field">
                <span>Submission date</span>
                <input type="date" value={form.submissionDate} onChange={(e) => setForm({ ...form, submissionDate: e.target.value })} />
              </label>
              <label className="pel-field">
                <span>Offer details</span>
                <input value={form.offerDetails} onChange={(e) => setForm({ ...form, offerDetails: e.target.value })} placeholder="Conditions, scholarship, deposit..." />
              </label>
              {canAssign && (
                <label className="pel-field pel-field-full">
                  <span>Assigned employee</span>
                  <select value={form.assignedEmployeeId} onChange={(e) => setForm({ ...form, assignedEmployeeId: e.target.value })}>
                    <option value="">Unassigned</option>
                    {employees.filter((e) => e.status === 'ACTIVE').map((emp) => (
                      <option key={emp.id} value={emp.id}>{emp.firstName} {emp.lastName}</option>
                    ))}
                  </select>
                </label>
              )}
              <div className="pel-field pel-field-full">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span>Deadlines</span>
                  <button className="pel-link-btn" onClick={addDeadlineRow} type="button">
                    + Add deadline
                  </button>
                </div>
                {form.deadlines.length === 0 ? (
                  <p className="pel-muted-note">No deadlines added.</p>
                ) : (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {form.deadlines.map((row, idx) => (
                      <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 160px auto', gap: 8, alignItems: 'center' }}>
                        <input
                          placeholder="e.g. Submission deadline"
                          required
                          value={row.label}
                          onChange={(e) => updateDeadlineRow(idx, { label: e.target.value })}
                        />
                        <input
                          required
                          type="date"
                          value={row.dueDate}
                          onChange={(e) => updateDeadlineRow(idx, { dueDate: e.target.value })}
                        />
                        <button
                          className="pel-link-btn"
                          onClick={() => removeDeadlineRow(idx)}
                          type="button"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <label className="pel-field pel-field-full">
                <span>Notes</span>
                <textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </label>
            </div>
            <div className="pel-modal-actions">
              <button className="pel-secondary-action" onClick={() => setShowForm(false)} type="button">Cancel</button>
              <button className="pel-primary-action" disabled={saving} type="submit">
                {saving ? 'Saving…' : 'Save application'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
