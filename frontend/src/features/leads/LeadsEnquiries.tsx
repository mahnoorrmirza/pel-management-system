import {
  apiClient,
  type AssignableEmployeeApiRecord,
  type LeadApiRecord,
} from '../../api/apiClient'
import { useEffect, useState, useCallback, useMemo, type FormEvent } from 'react'
import { useAuth } from '../../auth/AuthContext'
import {
  ArchiveActionButton,
  FavoriteToggleButton,
} from '../../components/WorkspaceBar'
import { formatAssignedLabel } from '../../components/ui/ownershipLabel'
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
  'Follow-up Needed',
  'Interested',
  'Qualified',
  'Converted',
  'Lost',
]

const LEAD_STATUS_DEFINITIONS: Record<string, string> = {
  New: 'Incoming enquiry awaiting first outreach.',
  Contacted: 'Initial outreach completed; awaiting a reply or next step.',
  'Follow-up Needed': 'Requires another call, message, or scheduled check-in.',
  Interested: 'Prospective student has expressed clear interest in studying abroad.',
  Qualified: 'Meets core criteria and is ready for student conversion.',
  Converted: 'Converted into a student record via Convert to student.',
  Lost: 'Closed without converting into a student.',
}

type LeadActivityItem = {
  id: string
  action: string
  metadata: unknown
  createdAt: string
  actor: { id: string; firstName: string; lastName: string; email: string } | null
}

function formatLeadActivity(item: LeadActivityItem): string {
  const meta =
    item.metadata && typeof item.metadata === 'object'
      ? (item.metadata as Record<string, unknown>)
      : null
  const prev = typeof meta?.previousStatus === 'string' ? meta.previousStatus : null
  const next = typeof meta?.newStatus === 'string' ? meta.newStatus : null

  if (item.action === 'lead.status_changed' && prev && next) {
    return `Changed status from ${prev} to ${next}${meta?.source === 'follow_up' ? ' (during follow-up)' : ''}.`
  }
  if (item.action === 'lead.created') {
    return 'Created enquiry.'
  }
  if (item.action === 'lead.follow_up_logged') {
    return 'Logged a follow-up note.'
  }
  if (item.action === 'lead.converted') {
    const ref = typeof meta?.studentReference === 'string' ? ` as ${meta.studentReference}` : ''
    return `Converted enquiry to student${ref}${prev && next ? ` (${prev} → ${next})` : ''}.`
  }
  if (item.action === 'lead.updated') {
    const fields = Array.isArray(meta?.updatedFields)
      ? meta.updatedFields.filter((f): f is string => typeof f === 'string')
      : []
    const detail = fields.length > 0 ? ` (${fields.join(', ')})` : ''
    return `Updated enquiry details${detail}.`
  }
  if (item.action === 'leads.archived') {
    return 'Moved enquiry to Trash.'
  }
  if (item.action === 'leads.restored') {
    return 'Restored enquiry from Trash.'
  }
  return item.action
}

type PipelineKey =
  | ''
  | 'uncontacted'
  | 'contacted'
  | 'followUpNeeded'
  | 'followUpDue'
  | 'interested'
  | 'qualified'
  | 'closed'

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
  const canViewActivity =
    isAdmin ||
    perms.includes('activity.view.all') ||
    perms.includes('activity.view.team') ||
    perms.includes('activity.view.self')

  const configuredStatuses = getActiveOptions('LEAD_STATUSES')
  const leadStatuses = useMemo(() => {
    const merged: string[] = []
    for (const status of DEFAULT_LEAD_STATUSES) {
      if (!merged.includes(status)) merged.push(status)
    }
    for (const status of configuredStatuses) {
      if (status && !merged.includes(status)) merged.push(status)
    }
    return merged
  }, [configuredStatuses])

  // Converted is strictly managed by the Convert to student workflow, never free-form selection.
  const editableLeadStatuses = useMemo(
    () => leadStatuses.filter((status) => status !== 'Converted'),
    [leadStatuses],
  )

  const configuredSources = getActiveOptions('LEAD_SOURCES')
  const leadSources = configuredSources.length > 0 ? configuredSources : DEFAULT_LEAD_SOURCES
  const countryOptions = getActiveOptions('COUNTRIES')
  const degreeOptions = getActiveOptions('DEGREE_LEVELS')

  const [leads, setLeads] = useState<LeadApiRecord[]>([])
  const [employees, setEmployees] = useState<AssignableEmployeeApiRecord[]>([])
  const [summary, setSummary] = useState<{
    total: number
    uncontacted: number
    contacted: number
    followUpNeeded: number
    followUpDue: number
    interested: number
    qualified: number
    closed: number
    statusCounts: Record<string, number>
  }>({
    total: 0,
    uncontacted: 0,
    contacted: 0,
    followUpNeeded: 0,
    followUpDue: 0,
    interested: 0,
    qualified: 0,
    closed: 0,
    statusCounts: {},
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
  const [statusUpdating, setStatusUpdating] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [detailNotice, setDetailNotice] = useState('')
  const [leadActivity, setLeadActivity] = useState<LeadActivityItem[]>([])
  const [activityLoading, setActivityLoading] = useState(false)

  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingOriginalStatus, setEditingOriginalStatus] = useState<string | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [duplicates, setDuplicates] = useState<{
    leads: { id: string; reference: string; fullName: string; email: string; phone: string; status: string }[]
    students: { id: string; reference: string; fullName: string; email: string; phone: string; status: string }[]
  }>({ leads: [], students: [] })

  const [followUpNote, setFollowUpNote] = useState('')
  const [followUpNextDate, setFollowUpNextDate] = useState('')
  const [followUpStatus, setFollowUpStatus] = useState('')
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
      if (sumRes) {
        setSummary({
          total: sumRes.total,
          uncontacted: sumRes.uncontacted,
          contacted: sumRes.contacted ?? sumRes.statusCounts?.Contacted ?? 0,
          followUpNeeded:
            sumRes.followUpNeeded ?? sumRes.statusCounts?.['Follow-up Needed'] ?? 0,
          followUpDue: sumRes.followUpDue,
          interested: sumRes.interested,
          qualified: sumRes.qualified,
          closed: sumRes.closed,
          statusCounts: sumRes.statusCounts ?? {
            New: sumRes.uncontacted,
            Contacted: sumRes.contacted ?? 0,
            'Follow-up Needed': sumRes.followUpNeeded ?? 0,
            Interested: sumRes.interested,
            Qualified: sumRes.qualified,
          },
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Give it another try.')
    } finally {
      setLoading(false)
    }
  }, [page, localSearch, statusFilter, sourceFilter, assigneeFilter, pipelineFilter, sortBy, sortOrder])

  const loadLeadActivity = useCallback(
    async (leadId: string) => {
      if (!canViewActivity) {
        return
      }
      setActivityLoading(true)
      try {
        const res = await apiClient.listActivity({
          entityType: 'Lead',
          entityId: leadId,
          pageSize: 20,
        })
        setLeadActivity(res.data)
      } catch {
        setLeadActivity([])
      } finally {
        setActivityLoading(false)
      }
    },
    [canViewActivity],
  )

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => {
    void apiClient.listAssignableEmployees(canAssign ? 'leads.assign' : undefined).then(setEmployees).catch(() => undefined)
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
      .then((lead) => {
        setDetailError('')
        setDetailNotice('')
        setSelected(lead)
      })
      .catch(() => undefined)
  }, [recordToOpen?.id, recordToOpen?.token])

  useEffect(() => {
    const leadId = selected?.id
    if (!leadId) return
    const timer = window.setTimeout(() => {
      void loadLeadActivity(leadId)
    }, 0)
    void apiClient
      .recordRecentView({
        entityType: 'Lead',
        entityId: leadId,
        label: selected.fullName,
      })
      .catch(() => undefined)
    return () => window.clearTimeout(timer)
  }, [selected?.id, selected?.fullName, loadLeadActivity])

  async function ensureEmployeesLoaded() {
    if (!canAssign || employees.length > 0) return
    setEmployees(await apiClient.listAssignableEmployees('leads.assign'))
  }

  function openDetail(lead: LeadApiRecord) {
    setDetailError('')
    setDetailNotice('')
    setFollowUpNote('')
    setFollowUpNextDate('')
    setFollowUpStatus('')
    setSelected(lead)
  }

  function openCreate() {
    setEditingId(null)
    setEditingOriginalStatus(null)
    setForm(EMPTY_FORM)
    setShowForm(true)
    void ensureEmployeesLoaded()
  }

  function openEdit(lead: LeadApiRecord) {
    setEditingId(lead.id)
    setEditingOriginalStatus(lead.status)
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

  async function handleQuickStatusChange(nextStatus: string) {
    if (!selected || !canManage || selected.convertedStudentId) return
    if (!nextStatus || nextStatus === selected.status) return

    setStatusUpdating(true)
    setDetailError('')
    setDetailNotice('')
    setError('')
    try {
      const previousStatus = selected.status
      const updated = await apiClient.updateLead(selected.id, { status: nextStatus })
      setSelected(updated)
      setLeads((prev) => prev.map((row) => (row.id === updated.id ? updated : row)))
      setDetailNotice(`Status updated from ${previousStatus} to ${updated.status}.`)
      setNotice(`Updated ${updated.reference} status to ${updated.status}.`)
      await Promise.all([load(), loadLeadActivity(updated.id)])
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Could not update status.')
    } finally {
      setStatusUpdating(false)
    }
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    setDetailError('')
    setDetailNotice('')
    try {
      const statusChanged = !editingId || form.status !== editingOriginalStatus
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
        englishProficiency: form.englishProficiency || undefined,
        followUpDate: form.followUpDate || null,
        notes: form.notes || undefined,
        ...(statusChanged ? { status: form.status } : {}),
        ...(canAssign ? { assignedEmployeeId: form.assignedEmployeeId || null } : {}),
      }
      const saved = editingId
        ? await apiClient.updateLead(editingId, payload)
        : await apiClient.createLead(payload)
      setShowForm(false)
      setSelected(saved)
      setNotice(
        editingId && form.status !== editingOriginalStatus
          ? `Changes saved. Status updated to ${saved.status}.`
          : 'Changes saved.',
      )
      setDetailNotice(
        editingId && form.status !== editingOriginalStatus
          ? `Status updated from ${editingOriginalStatus} to ${saved.status}.`
          : 'Enquiry details saved.',
      )
      await Promise.all([load(), loadLeadActivity(saved.id)])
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
    setDetailError('')
    setDetailNotice('')
    try {
      const updated = await apiClient.addLeadFollowUp(selected.id, {
        note: followUpNote.trim(),
        followUpDate: followUpNextDate || undefined,
        ...(followUpStatus ? { status: followUpStatus } : {}),
      })
      const statusNote =
        followUpStatus && followUpStatus !== selected.status
          ? ` Status updated to ${updated.status}.`
          : ''
      setSelected(updated)
      setLeads((prev) => prev.map((row) => (row.id === updated.id ? updated : row)))
      setFollowUpNote('')
      setFollowUpNextDate('')
      setFollowUpStatus('')
      setDetailNotice(`Follow-up logged and task synced.${statusNote}`)
      setNotice(`Follow-up logged and task synced.${statusNote}`)
      await Promise.all([load(), loadLeadActivity(updated.id)])
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Could not log follow-up.')
    } finally {
      setSaving(false)
    }
  }

  async function handleConvert(event: FormEvent) {
    event.preventDefault()
    if (!selected || !convertDob) return
    setSaving(true)
    setError('')
    setDetailError('')
    try {
      const result = await apiClient.convertLead(selected.id, {
        dateOfBirth: convertDob,
      })
      setSelected(result.lead)
      setConvertOpen(false)
      setConvertDob('')
      setDetailNotice(`Converted to student ${result.student.reference}.`)
      setNotice(`Converted to student ${result.student.reference}.`)
      await Promise.all([load(), loadLeadActivity(result.lead.id)])
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Could not convert enquiry.')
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
    const touchedSelected = selected && selectedIds.includes(selected.id) ? selected.id : null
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
      if (touchedSelected) {
        const refreshed = await apiClient.getLead(touchedSelected).catch(() => null)
        if (refreshed) {
          setSelected(refreshed)
          await loadLeadActivity(refreshed.id)
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk update failed.')
    } finally {
      setBulkBusy(false)
    }
  }

  const getStatusCount = (status: string): number => {
    if (status in summary.statusCounts) {
      return summary.statusCounts[status] ?? 0
    }
    if (status === 'New') return summary.uncontacted
    if (status === 'Contacted') return summary.contacted
    if (status === 'Follow-up Needed') return summary.followUpNeeded
    if (status === 'Interested') return summary.interested
    if (status === 'Qualified') return summary.qualified
    return 0
  }

  const statusFormOptions = editingId && editingOriginalStatus === 'Converted'
    ? ['Converted']
    : editableLeadStatuses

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
        aria-label="Enquiry status filters"
        role="tablist"
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}
      >
        <button
          aria-selected={statusFilter === '' && pipelineFilter === ''}
          className={`pel-tab-btn${statusFilter === '' && pipelineFilter === '' ? ' is-active' : ''}`}
          onClick={() => {
            setPage(1)
            setStatusFilter('')
            setPipelineFilter('')
          }}
          role="tab"
          type="button"
        >
          All enquiries <span style={{ opacity: 0.75, marginLeft: 4 }}>({summary.total})</span>
        </button>
        {leadStatuses.map((status) => {
          const active = statusFilter === status && pipelineFilter === ''
          return (
            <button
              aria-selected={active}
              className={`pel-tab-btn${active ? ' is-active' : ''}`}
              key={status}
              onClick={() => {
                setPage(1)
                setPipelineFilter('')
                setStatusFilter(status)
              }}
              role="tab"
              title={LEAD_STATUS_DEFINITIONS[status] ?? undefined}
              type="button"
            >
              {status} <span style={{ opacity: 0.75, marginLeft: 4 }}>({getStatusCount(status)})</span>
            </button>
          )
        })}
        <button
          aria-selected={pipelineFilter === 'followUpDue'}
          className={`pel-tab-btn${pipelineFilter === 'followUpDue' ? ' is-active' : ''}`}
          onClick={() => {
            setPage(1)
            setStatusFilter('')
            setPipelineFilter('followUpDue')
          }}
          role="tab"
          title="Open enquiries whose scheduled follow-up date is today or overdue."
          type="button"
        >
          Follow-up due <span style={{ opacity: 0.75, marginLeft: 4 }}>({summary.followUpDue})</span>
        </button>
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
            setPipelineFilter('')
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
            {editableLeadStatuses.map((status) => (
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
                        {formatAssignedLabel(
                          lead.assignedEmployeeId,
                          lead.assignedEmployee,
                          state.user?.id,
                        )}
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
                        <button className="pel-link-btn" onClick={() => openDetail(lead)} type="button">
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

            {detailError && (
              <div className="pel-inline-alert is-error" role="alert" style={{ marginBottom: 12 }}>
                {detailError}
              </div>
            )}
            {detailNotice && (
              <div className="pel-inline-alert is-success" role="status" style={{ marginBottom: 12 }}>
                {detailNotice}
              </div>
            )}

            <div className="pel-detail-grid">
              <div>
                <span>Status</span>
                {canManage && !selected.convertedStudentId ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <select
                        aria-label="Enquiry status"
                        disabled={statusUpdating}
                        onChange={(e) => void handleQuickStatusChange(e.target.value)}
                        value={selected.status}
                      >
                        {selected.status && !editableLeadStatuses.includes(selected.status) && (
                          <option value={selected.status}>{selected.status}</option>
                        )}
                        {editableLeadStatuses.map((status) => (
                          <option key={status} value={status}>{status}</option>
                        ))}
                      </select>
                      <span className={getStatusBadgeClass(selected.status)}>
                        {statusUpdating ? 'Saving…' : selected.status}
                      </span>
                    </div>
                    <small className="pel-muted-note">
                      {LEAD_STATUS_DEFINITIONS[selected.status] ?? 'Custom status.'}
                      {canConvert ? ' Use Convert to student for Converted.' : ''}
                    </small>
                  </div>
                ) : (
                  <strong>
                    <span className={getStatusBadgeClass(selected.status)}>{selected.status}</span>
                  </strong>
                )}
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
                  {formatAssignedLabel(
                    selected.assignedEmployeeId,
                    selected.assignedEmployee,
                    state.user?.id,
                  )}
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
                <div className="pel-inline-row" style={{ flexWrap: 'wrap' }}>
                  <label>
                    Next follow-up date
                    <input
                      onChange={(e) => setFollowUpNextDate(e.target.value)}
                      type="date"
                      value={followUpNextDate}
                    />
                  </label>
                  <label>
                    Update status (optional)
                    <select
                      aria-label="Follow-up status update"
                      onChange={(e) => setFollowUpStatus(e.target.value)}
                      value={followUpStatus}
                    >
                      <option value="">Keep current ({selected.status})</option>
                      {editableLeadStatuses.map((status) => (
                        <option key={status} value={status}>{status}</option>
                      ))}
                    </select>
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

            {canViewActivity && (
              <div className="pel-history-list">
                <h3>Activity history</h3>
                {activityLoading ? (
                  <p className="pel-muted-note">Loading activity…</p>
                ) : leadActivity.length === 0 ? (
                  <p className="pel-muted-note">No status or record activity recorded yet.</p>
                ) : (
                  <ul>
                    {leadActivity.map((item) => (
                      <li key={item.id}>
                        <strong>
                          {item.actor ? `${item.actor.firstName} ${item.actor.lastName}` : 'System'}
                        </strong>
                        <p>{formatLeadActivity(item)}</p>
                        <small>{formatDateTime(item.createdAt)}</small>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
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
                  {form.status && !statusFormOptions.includes(form.status) && (
                    <option value={form.status}>{form.status}</option>
                  )}
                  {statusFormOptions.map((status) => <option key={status} value={status}>{status}</option>)}
                </select>
                <small className="pel-muted-note">
                  {LEAD_STATUS_DEFINITIONS[form.status] ?? 'Custom status.'}
                  {form.status !== 'Converted' ? ' To mark as Converted, use Convert to student.' : ''}
                </small>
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
