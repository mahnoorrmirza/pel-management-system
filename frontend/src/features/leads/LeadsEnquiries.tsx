import { apiClient, type EmployeeApiRecord, type LeadApiRecord } from '../../api/apiClient'
import { useEffect, useState, useCallback, type FormEvent } from 'react'
import { useAuth } from '../../auth/AuthContext'
import {
  ArchiveActionButton,
  FavoriteToggleButton,
} from '../../components/WorkspaceBar'
import {
  getDueDateToneClass,
  getStatusBadgeClass,
} from '../../components/ui/statusTone'
import { useWorkspaceSettings } from '../../settings/WorkspaceSettingsContext'
import './LeadsEnquiries.css'

type LeadsEnquiriesProps = {
  searchQuery?: string
  onSearchQueryChange?: (value: string) => void
  recordToOpen?: { page: string; id: string; token: number } | null
}

const DEFAULT_LEAD_STATUSES = [
  'New',
  'Contacted',
  'Interested',
  'Follow-up Needed',
  'Qualified',
  'Converted',
  'Lost',
]

type PipelineKey = '' | 'uncontacted' | 'followUpDue' | 'interested' | 'qualified' | 'closed'

const PIPELINE_FILTERS: { key: PipelineKey; label: string }[] = [
  { key: '', label: 'All enquiries' },
  { key: 'uncontacted', label: 'Uncontacted' },
  { key: 'followUpDue', label: 'Follow-up due' },
  { key: 'interested', label: 'Interested' },
  { key: 'qualified', label: 'Qualified' },
  { key: 'closed', label: 'Closed' },
]

const DEFAULT_LEAD_SOURCES = [
  'Walk-in',
  'Phone Call',
  'WhatsApp',
  'Website',
  'Social Media',
  'Referral',
  'Event',
]

const EMPTY_FORM = {
  fullName: '',
  phone: '',
  email: '',
  city: '',
  intendedDestination: 'United Kingdom',
  intendedDegree: 'Masters',
  preferredSubject: '',
  currentEducation: '',
  academicScore: '',
  englishProficiency: '',
  source: 'Walk-in',
  status: 'New',
  assignedEmployeeId: '',
  followUpDate: '',
  notes: '',
}

export default function LeadsEnquiries({
  searchQuery = '',
  recordToOpen,
}: LeadsEnquiriesProps) {
  const { state } = useAuth()
  const { getActiveOptions, formatDate, formatDateTime } = useWorkspaceSettings()
  const perms = state.user?.permissions ?? []
  const isAdmin = state.user?.roles.some((r) => r.key === 'admin') ?? false
  const canManage = isAdmin || perms.includes('leads.manage')
  const canAssign = isAdmin || perms.includes('leads.assign')
  const canConvert = isAdmin || perms.includes('leads.convert')

  const configuredStatuses = getActiveOptions('LEAD_STATUSES')
  const baseLeadStatuses = configuredStatuses.length > 0 ? configuredStatuses : DEFAULT_LEAD_STATUSES
  const leadStatuses = baseLeadStatuses.includes('Interested')
    ? baseLeadStatuses
    : [...baseLeadStatuses, 'Interested']
  const configuredSources = getActiveOptions('LEAD_SOURCES')
  const leadSources = configuredSources.length > 0 ? configuredSources : DEFAULT_LEAD_SOURCES
  const countryOptions = getActiveOptions('COUNTRIES')
  const degreeOptions = getActiveOptions('DEGREE_LEVELS')

  const [leads, setLeads] = useState<LeadApiRecord[]>([])
  const [employees, setEmployees] = useState<EmployeeApiRecord[]>([])
  const [summary, setSummary] = useState({
    total: 0,
    uncontacted: 0,
    followUpDue: 0,
    interested: 0,
    qualified: 0,
    closed: 0,
  })
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [pipelineFilter, setPipelineFilter] = useState<PipelineKey>('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [assigneeFilter, setAssigneeFilter] = useState('')
  const [localSearch, setLocalSearch] = useState(searchQuery)
  const [sortBy, setSortBy] = useState<'createdAt' | 'followUpDate' | 'fullName'>('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [bulkStatus, setBulkStatus] = useState('')
  const [bulkAssigneeId, setBulkAssigneeId] = useState('')
  const [bulkBusy, setBulkBusy] = useState(false)

  const [selected, setSelected] = useState<LeadApiRecord | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [duplicates, setDuplicates] = useState<{
    leads: { id: string; reference: string; fullName: string; email: string; phone: string; status: string }[]
    students: { id: string; reference: string; fullName: string; email: string; phone: string; status: string }[]
  }>({ leads: [], students: [] })

  const [followUpNote, setFollowUpNote] = useState('')
  const [followUpNextDate, setFollowUpNextDate] = useState('')
  const [convertOpen, setConvertOpen] = useState(false)
  const [convertDob, setConvertDob] = useState('')

  const [prevSearchQuery, setPrevSearchQuery] = useState(searchQuery)
  if (searchQuery !== prevSearchQuery) {
    setPrevSearchQuery(searchQuery)
    setLocalSearch(searchQuery)
  }

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [res, sumRes] = await Promise.all([
        apiClient.listLeads({
          page,
          pageSize: 15,
          search: localSearch.trim() || undefined,
          status: statusFilter || undefined,
          source: sourceFilter || undefined,
          assignedEmployeeId: assigneeFilter || undefined,
          pipeline: pipelineFilter || undefined,
          sortBy,
          sortOrder,
        }),
        apiClient.getLeadsSummary().catch(() => null),
      ])
      setLeads(res.data)
      setTotal(res.pagination.total)
      setTotalPages(Math.max(1, res.pagination.totalPages))
      if (sumRes) setSummary(sumRes)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Give it another try.')
    } finally {
      setLoading(false)
    }
  }, [page, localSearch, statusFilter, sourceFilter, assigneeFilter, pipelineFilter, sortBy, sortOrder])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => {
    if (!canAssign) return
    void apiClient.listAssignableEmployees().then(setEmployees).catch(() => undefined)
  }, [canAssign])

  useEffect(() => {
    const email = form.email.trim()
    const phone = form.phone.trim()
    const hasLookupContact = email.includes('@') || phone.replace(/\D+/g, '').length >= 7
    let active = true
    const timer = window.setTimeout(() => {
      if (!showForm || !hasLookupContact) {
        if (active) setDuplicates({ leads: [], students: [] })
        return
      }
      void apiClient
        .findLeadDuplicates({
          email: email.includes('@') ? email : undefined,
          phone: phone.replace(/\D+/g, '').length >= 7 ? phone : undefined,
          excludeId: editingId ?? undefined,
        })
        .then((res) => {
          if (active) setDuplicates(res)
        })
        .catch(() => {
          if (active) setDuplicates({ leads: [], students: [] })
        })
    }, 350)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [showForm, form.email, form.phone, editingId])

  useEffect(() => {
    if (!recordToOpen?.id) return
    void apiClient
      .getLead(recordToOpen.id)
      .then((lead) => setSelected(lead))
      .catch(() => undefined)
  }, [recordToOpen?.id, recordToOpen?.token])

  useEffect(() => {
    if (!selected?.id) return
    void apiClient
      .recordRecentView({
        entityType: 'Lead',
        entityId: selected.id,
        label: selected.fullName,
      })
      .catch(() => undefined)
  }, [selected?.id, selected?.fullName])

  async function ensureEmployeesLoaded() {
    if (!canAssign || employees.length > 0) return
    setEmployees(await apiClient.listAssignableEmployees())
  }

  function openCreate() {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setShowForm(true)
    void ensureEmployeesLoaded()
  }

  function openEdit(lead: LeadApiRecord) {
    setEditingId(lead.id)
    setForm({
      fullName: lead.fullName,
      phone: lead.phone,
      email: lead.email,
      city: lead.city,
      intendedDestination: lead.intendedDestination,
      intendedDegree: lead.intendedDegree,
      preferredSubject: lead.preferredSubject,
      currentEducation: lead.currentEducation,
      academicScore: lead.academicScore,
      englishProficiency: lead.englishProficiency ?? '',
      source: lead.source,
      status: lead.status,
      assignedEmployeeId: lead.assignedEmployeeId ?? '',
      followUpDate: lead.followUpDate ? lead.followUpDate.slice(0, 10) : '',
      notes: lead.notes ?? '',
    })
    setShowForm(true)
    void ensureEmployeesLoaded()
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const payload: Record<string, unknown> = {
        fullName: form.fullName,
        phone: form.phone,
        email: form.email,
        city: form.city,
        intendedDestination: form.intendedDestination,
        intendedDegree: form.intendedDegree,
        preferredSubject: form.preferredSubject,
        currentEducation: form.currentEducation,
        academicScore: form.academicScore,
        source: form.source,
        status: form.status,
        englishProficiency: form.englishProficiency || undefined,
        followUpDate: form.followUpDate || null,
        notes: form.notes || undefined,
        ...(canAssign ? { assignedEmployeeId: form.assignedEmployeeId || null } : {}),
      }
      const saved = editingId
        ? await apiClient.updateLead(editingId, payload)
        : await apiClient.createLead(payload)
      setShowForm(false)
      setSelected(saved)
      setNotice('Changes saved.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save enquiry.')
    } finally {
      setSaving(false)
    }
  }

  async function handleAddFollowUp(event: FormEvent) {
    event.preventDefault()
    if (!selected || !followUpNote.trim()) return
    setSaving(true)
    setError('')
    try {
      const updated = await apiClient.addLeadFollowUp(selected.id, {
        note: followUpNote.trim(),
        followUpDate: followUpNextDate || undefined,
      })
      setSelected(updated)
      setFollowUpNote('')
      setFollowUpNextDate('')
      setNotice('Follow-up logged and task synced.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not log follow-up.')
    } finally {
      setSaving(false)
    }
  }

  async function handleConvert(event: FormEvent) {
    event.preventDefault()
    if (!selected || !convertDob) return
    setSaving(true)
    setError('')
    try {
      const result = await apiClient.convertLead(selected.id, {
        dateOfBirth: convertDob,
      })
      setSelected(result.lead)
      setConvertOpen(false)
      setConvertDob('')
      setNotice(`Converted to student ${result.student.reference}.`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not convert enquiry.')
    } finally {
      setSaving(false)
    }
  }

  async function handleBulkApply() {
    if (selectedIds.length === 0) return
    if (!bulkStatus && bulkAssigneeId === '') {
      setError('Select a new status or assignee to apply.')
      return
    }
    setBulkBusy(true)
    setError('')
    setNotice('')
    try {
      const payload: { leadIds: string[]; status?: string; assignedEmployeeId?: string | null } = {
        leadIds: selectedIds,
      }
      if (bulkStatus) payload.status = bulkStatus
      if (bulkAssigneeId === '__unassigned__') {
        payload.assignedEmployeeId = null
      } else if (bulkAssigneeId) {
        payload.assignedEmployeeId = bulkAssigneeId
      }
      const res = await apiClient.bulkUpdateLeads(payload)
      setSelectedIds([])
      setBulkStatus('')
      setBulkAssigneeId('')
      setNotice(
        `Updated ${res.updatedCount} enquir${res.updatedCount === 1 ? 'y' : 'ies'}${
          res.skippedCount > 0 ? ` (${res.skippedCount} skipped)` : ''
        }.`,
      )
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk update failed.')
    } finally {
      setBulkBusy(false)
    }
  }

  return (
    <div className="leads-page pel-module-shell">
      <header className="leads-header">
        <div>
          <p className="pel-panel-eyebrow">ENQUIRY PIPELINE</p>
          <h1>Enquiries</h1>
          <p>Keep tabs on incoming enquiries, plan follow-ups, and turn ready leads into students.</p>
        </div>
        <div className="leads-header-actions">
          <button className="pel-secondary-action" onClick={() => void load()} type="button">
            Refresh
          </button>
          {canManage && (
            <button className="pel-primary-action" onClick={openCreate} type="button">
              + New enquiry
            </button>
          )}
        </div>
      </header>

      {error && <div className="pel-inline-alert is-error" role="alert">{error}</div>}
      {notice && <div className="pel-inline-alert is-success" role="status">{notice}</div>}

      <div
        aria-label="Enquiry pipeline filters"
        role="tablist"
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}
      >
        {PIPELINE_FILTERS.map((item) => {
          const count =
            item.key === ''
              ? summary.total
              : item.key === 'uncontacted'
                ? summary.uncontacted
                : item.key === 'followUpDue'
                  ? summary.followUpDue
                  : item.key === 'interested'
                    ? summary.interested
                    : item.key === 'qualified'
                      ? summary.qualified
                      : summary.closed
          const active = pipelineFilter === item.key
          return (
            <button
              aria-selected={active}
              className={`pel-tab-btn${active ? ' is-active' : ''}`}
              key={item.key || 'all'}
              onClick={() => {
                setPage(1)
                setPipelineFilter(item.key)
              }}
              role="tab"
              type="button"
            >
              {item.label} <span style={{ opacity: 0.75, marginLeft: 4 }}>({count})</span>
            </button>
          )
        })}
      </div>

      <section className="pel-filter-bar">
        <input
          aria-label="Search enquiries"
          onChange={(e) => {
            setPage(1)
            setLocalSearch(e.target.value)
          }}
          placeholder="Search name, ref, email, phone..."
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
          {leadStatuses.map((status) => (
            <option key={status} value={status}>{status}</option>
          ))}
        </select>
        <select
          aria-label="Filter by source"
          onChange={(e) => {
            setPage(1)
            setSourceFilter(e.target.value)
          }}
          value={sourceFilter}
        >
          <option value="">All sources</option>
          {leadSources.map((source) => (
            <option key={source} value={source}>{source}</option>
          ))}
        </select>
        {canAssign && (
          <select
            aria-label="Filter by assigned employee"
            onChange={(e) => {
              setPage(1)
              setAssigneeFilter(e.target.value)
            }}
            value={assigneeFilter}
          >
            <option value="">All assignees</option>
            {employees.filter((e) => e.status === 'ACTIVE').map((emp) => (
              <option key={emp.id} value={emp.id}>{emp.firstName} {emp.lastName}</option>
            ))}
          </select>
        )}
        <select
          aria-label="Sort enquiries"
          onChange={(e) => {
            const [col, dir] = e.target.value.split(':') as [
              'createdAt' | 'followUpDate' | 'fullName',
              'asc' | 'desc',
            ]
            setSortBy(col)
            setSortOrder(dir)
          }}
          value={`${sortBy}:${sortOrder}`}
        >
          <option value="createdAt:desc">Newest first</option>
          <option value="createdAt:asc">Oldest first</option>
          <option value="followUpDate:asc">Follow-up soonest</option>
          <option value="fullName:asc">Name A–Z</option>
        </select>
      </section>

      {canManage && selectedIds.length > 0 && (
        <div
          className="pel-inline-alert"
          role="region"
          aria-label="Bulk actions"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 10,
            marginBottom: 14,
          }}
        >
          <strong>{selectedIds.length} selected</strong>
          <select
            aria-label="Bulk status update"
            onChange={(e) => setBulkStatus(e.target.value)}
            value={bulkStatus}
          >
            <option value="">Set status…</option>
            {leadStatuses.filter((s) => s !== 'Converted').map((status) => (
              <option key={status} value={status}>{status}</option>
            ))}
          </select>
          {canAssign && (
            <select
              aria-label="Bulk assign employee"
              onChange={(e) => setBulkAssigneeId(e.target.value)}
              value={bulkAssigneeId}
            >
              <option value="">Assign to…</option>
              <option value="__unassigned__">Unassigned</option>
              {employees.filter((e) => e.status === 'ACTIVE').map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.firstName} {emp.lastName}</option>
              ))}
            </select>
          )}
          <button
            className="pel-primary-action"
            disabled={bulkBusy}
            onClick={() => void handleBulkApply()}
            type="button"
          >
            {bulkBusy ? 'Applying…' : 'Apply updates'}
          </button>
          <button
            className="pel-secondary-action"
            onClick={() => setSelectedIds([])}
            type="button"
          >
            Clear
          </button>
        </div>
      )}

      <section className="pel-table-card">
        {loading ? (
          <div className="pel-empty-state"><strong>Loading enquiries…</strong></div>
        ) : leads.length === 0 ? (
          <div className="pel-empty-state">
            <strong>No enquiries here yet</strong>
            <p>Add a new enquiry or tweak your filters to see matching records.</p>
          </div>
        ) : (
          <>
            <div className="pel-table-wrap">
              <table className="pel-data-table">
                <thead>
                  <tr>
                    {canManage && (
                      <th style={{ width: 34 }}>
                        <input
                          aria-label="Select all enquiries on this page"
                          checked={
                            leads.filter((l) => !l.convertedStudentId).length > 0 &&
                            leads
                              .filter((l) => !l.convertedStudentId)
                              .every((l) => selectedIds.includes(l.id))
                          }
                          onChange={(e) => {
                            const eligibleIds = leads
                              .filter((l) => !l.convertedStudentId)
                              .map((l) => l.id)
                            setSelectedIds(e.target.checked ? eligibleIds : [])
                          }}
                          type="checkbox"
                        />
                      </th>
                    )}
                    <th>Reference</th>
                    <th>Name</th>
                    <th>Destination</th>
                    <th>Source</th>
                    <th>Assigned</th>
                    <th>Follow-up</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {leads.map((lead) => (
                    <tr key={lead.id}>
                      {canManage && (
                        <td>
                          <input
                            aria-label={`Select ${lead.fullName}`}
                            checked={selectedIds.includes(lead.id)}
                            disabled={Boolean(lead.convertedStudentId)}
                            onChange={(e) => {
                              setSelectedIds((prev) =>
                                e.target.checked
                                  ? [...prev, lead.id]
                                  : prev.filter((id) => id !== lead.id),
                              )
                            }}
                            type="checkbox"
                          />
                        </td>
                      )}
                      <td><code>{lead.reference}</code></td>
                      <td>
                        <strong>{lead.fullName}</strong>
                        <small>{lead.email}</small>
                      </td>
                      <td>
                        {lead.intendedDestination}
                        <small>{lead.intendedDegree} · {lead.preferredSubject}</small>
                      </td>
                      <td>{lead.source}</td>
                      <td>
                        {lead.assignedEmployee
                          ? `${lead.assignedEmployee.firstName} ${lead.assignedEmployee.lastName}`
                          : 'Unassigned'}
                      </td>
                      <td>
                        {lead.followUpDate ? (() => {
                          const dueTone = getDueDateToneClass(
                            lead.followUpDate,
                            lead.status.toLowerCase() === 'converted' || lead.status.toLowerCase() === 'lost',
                          )
                          return dueTone ? (
                            <span className={dueTone}>{formatDate(lead.followUpDate)}</span>
                          ) : (
                            formatDate(lead.followUpDate)
                          )
                        })() : '—'}
                      </td>
                      <td>
                        <span className={getStatusBadgeClass(lead.status)}>
                          {lead.status}
                        </span>
                      </td>
                      <td>
                        <button className="pel-link-btn" onClick={() => setSelected(lead)} type="button">
                          View
                        </button>
                        {canManage && !lead.convertedStudentId && (
                          <button className="pel-link-btn" onClick={() => openEdit(lead)} type="button">
                            Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <footer className="pel-pagination">
              <span>{total} {total === 1 ? 'enquiry' : 'enquiries'}</span>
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
        <div className="pel-modal-backdrop" role="dialog" aria-modal="true" aria-label={selected.fullName}>
          <div className="pel-modal-panel pel-modal-lg">
            <div className="pel-modal-header">
              <div>
                <p className="pel-panel-eyebrow">{selected.reference}</p>
                <h2>{selected.fullName}</h2>
                <p>{selected.email} · {selected.phone} · {selected.city}</p>
              </div>
              <button className="pel-icon-button" onClick={() => setSelected(null)} type="button">×</button>
            </div>
            <div className="pel-detail-grid">
              <div>
                <span>Status</span>
                <strong>
                  <span className={getStatusBadgeClass(selected.status)}>{selected.status}</span>
                </strong>
              </div>
              <div><span>Source</span><strong>{selected.source}</strong></div>
              <div><span>Destination</span><strong>{selected.intendedDestination}</strong></div>
              <div><span>Degree</span><strong>{selected.intendedDegree}</strong></div>
              <div><span>Subject</span><strong>{selected.preferredSubject}</strong></div>
              <div><span>Education</span><strong>{selected.currentEducation} ({selected.academicScore})</strong></div>
              <div><span>Follow-up date</span><strong>{selected.followUpDate ? formatDate(selected.followUpDate) : 'Not scheduled'}</strong></div>
              <div>
                <span>Assigned employee</span>
                <strong>
                  {selected.assignedEmployee
                    ? `${selected.assignedEmployee.firstName} ${selected.assignedEmployee.lastName}`
                    : 'Unassigned'}
                </strong>
              </div>
              <div>
                <span>Student conversion</span>
                <strong>
                  {selected.convertedStudent
                    ? `Converted (${selected.convertedStudent.reference})`
                    : 'Not converted'}
                </strong>
              </div>
            </div>

            {selected.notes && <p className="pel-note-box">{selected.notes}</p>}

            <div className="pel-modal-actions">
              <FavoriteToggleButton
                entityId={selected.id}
                entityType="Lead"
                label={selected.fullName}
              />
              {canManage && !selected.convertedStudentId && (
                <button className="pel-secondary-action" onClick={() => openEdit(selected)} type="button">
                  Edit enquiry
                </button>
              )}
              {canConvert && !selected.convertedStudentId && (
                <button className="pel-primary-action" onClick={() => setConvertOpen(true)} type="button">
                  Convert to student
                </button>
              )}
              {canManage && (
                <ArchiveActionButton
                  entityId={selected.id}
                  entityType="lead"
                  label={selected.fullName}
                  onArchived={() => {
                    setNotice(`"${selected.fullName}" moved to Trash. You can restore it from Settings → Trash.`)
                    setSelected(null)
                    void load()
                  }}
                />
              )}
            </div>

            {canManage && !selected.convertedStudentId && (
              <form className="pel-inline-form" onSubmit={handleAddFollowUp}>
                <h3>Log follow-up</h3>
                <textarea
                  onChange={(e) => setFollowUpNote(e.target.value)}
                  placeholder="Call notes, next steps..."
                  required
                  rows={2}
                  value={followUpNote}
                />
                <div className="pel-inline-row">
                  <label>
                    Next follow-up date
                    <input
                      onChange={(e) => setFollowUpNextDate(e.target.value)}
                      type="date"
                      value={followUpNextDate}
                    />
                  </label>
                  <button className="pel-primary-action" disabled={saving} type="submit">
                    Log &amp; sync task
                  </button>
                </div>
              </form>
            )}

            <div className="pel-history-list">
              <h3>Contact history</h3>
              {selected.contactHistory.length === 0 ? (
                <p className="pel-muted-note">No follow-ups logged yet.</p>
              ) : (
                <ul>
                  {selected.contactHistory.map((item) => (
                    <li key={item.id}>
                      <strong>{item.author ? `${item.author.firstName} ${item.author.lastName}` : 'System'}</strong>
                      <p>{item.note}</p>
                      <small>
                        {formatDateTime(item.contactedAt)}
                        {item.followUpDate ? ` · Next: ${formatDate(item.followUpDate)}` : ''}
                      </small>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {convertOpen && selected && (
        <div className="pel-modal-backdrop" role="dialog" aria-modal="true" aria-label="Convert enquiry to student">
          <form className="pel-modal-panel" onSubmit={handleConvert}>
            <div className="pel-modal-header">
              <div>
                <p className="pel-panel-eyebrow">ONE-TIME CONVERSION</p>
                <h2>Convert {selected.fullName}</h2>
                <p>This creates a permanent student record linked to {selected.reference}.</p>
              </div>
              <button className="pel-icon-button" onClick={() => setConvertOpen(false)} type="button">×</button>
            </div>
            <label className="pel-field">
              <span>Date of birth *</span>
              <input
                onChange={(e) => setConvertDob(e.target.value)}
                required
                type="date"
                value={convertDob}
              />
            </label>
            <div className="pel-modal-actions">
              <button className="pel-secondary-action" onClick={() => setConvertOpen(false)} type="button">Cancel</button>
              <button className="pel-primary-action" disabled={saving} type="submit">
                {saving ? 'Converting…' : 'Confirm conversion'}
              </button>
            </div>
          </form>
        </div>
      )}

      {showForm && (
        <div className="pel-modal-backdrop" role="dialog" aria-modal="true" aria-label={editingId ? 'Edit enquiry' : 'New enquiry'}>
          <form className="pel-modal-panel pel-modal-lg" onSubmit={handleSave}>
            <div className="pel-modal-header">
              <h2>{editingId ? 'Edit enquiry' : 'New enquiry'}</h2>
              <button className="pel-icon-button" onClick={() => setShowForm(false)} type="button">×</button>
            </div>
            {(duplicates.leads.length > 0 || duplicates.students.length > 0) && (
              <div
                className="pel-inline-alert"
                role="status"
                style={{ marginBottom: 14, borderColor: 'rgba(217, 119, 6, 0.45)' }}
              >
                <strong>Possible duplicate contact found:</strong>{' '}
                {[
                  ...duplicates.leads.map((l) => `Enquiry ${l.reference} (${l.fullName})`),
                  ...duplicates.students.map((s) => `Student ${s.reference} (${s.fullName})`),
                ].join(', ')}
                . You can still save if this is a distinct record.
              </div>
            )}
            <div className="pel-form-grid">
              <label className="pel-field"><span>Full name *</span><input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></label>
              <label className="pel-field"><span>Email *</span><input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
              <label className="pel-field"><span>Phone *</span><input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
              <label className="pel-field"><span>City *</span><input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></label>
              <label className="pel-field">
                <span>Destination *</span>
                <input
                  list="pel-lead-countries"
                  required
                  value={form.intendedDestination}
                  onChange={(e) => setForm({ ...form, intendedDestination: e.target.value })}
                />
                <datalist id="pel-lead-countries">
                  {countryOptions.map((c) => <option key={c} value={c} />)}
                </datalist>
              </label>
              <label className="pel-field">
                <span>Degree *</span>
                <input
                  list="pel-lead-degrees"
                  required
                  value={form.intendedDegree}
                  onChange={(e) => setForm({ ...form, intendedDegree: e.target.value })}
                />
                <datalist id="pel-lead-degrees">
                  {degreeOptions.map((d) => <option key={d} value={d} />)}
                </datalist>
              </label>
              <label className="pel-field"><span>Subject *</span><input required value={form.preferredSubject} onChange={(e) => setForm({ ...form, preferredSubject: e.target.value })} /></label>
              <label className="pel-field"><span>Current education *</span><input required value={form.currentEducation} onChange={(e) => setForm({ ...form, currentEducation: e.target.value })} /></label>
              <label className="pel-field"><span>Academic score *</span><input required value={form.academicScore} onChange={(e) => setForm({ ...form, academicScore: e.target.value })} /></label>
              <label className="pel-field"><span>English proficiency</span><input value={form.englishProficiency} onChange={(e) => setForm({ ...form, englishProficiency: e.target.value })} placeholder="e.g. IELTS 6.5" /></label>
              <label className="pel-field">
                <span>Source *</span>
                <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
                  {form.source && !leadSources.includes(form.source) && (
                    <option value={form.source}>{form.source}</option>
                  )}
                  {leadSources.map((source) => <option key={source} value={source}>{source}</option>)}
                </select>
              </label>
              <label className="pel-field">
                <span>Status *</span>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  {form.status && !leadStatuses.includes(form.status) && (
                    <option value={form.status}>{form.status}</option>
                  )}
                  {leadStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
                </select>
              </label>
              <label className="pel-field"><span>Follow-up date</span><input type="date" value={form.followUpDate} onChange={(e) => setForm({ ...form, followUpDate: e.target.value })} /></label>
              {canAssign && (
                <label className="pel-field">
                  <span>Assigned employee</span>
                  <select value={form.assignedEmployeeId} onChange={(e) => setForm({ ...form, assignedEmployeeId: e.target.value })}>
                    <option value="">Unassigned</option>
                    {employees.filter((e) => e.status === 'ACTIVE').map((emp) => (
                      <option key={emp.id} value={emp.id}>{emp.firstName} {emp.lastName}</option>
                    ))}
                  </select>
                </label>
              )}
              <label className="pel-field pel-field-full"><span>Notes</span><textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
            </div>
            <div className="pel-modal-actions">
              <button className="pel-secondary-action" onClick={() => setShowForm(false)} type="button">Cancel</button>
              <button className="pel-primary-action" disabled={saving} type="submit">
                {saving ? 'Saving…' : 'Save enquiry'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
