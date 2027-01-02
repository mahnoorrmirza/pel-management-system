import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiClient, type ArchivedRecordApiRecord } from '../../api/apiClient'
import { useAuth } from '../../auth/AuthContext'
import { useWorkspaceSettings } from '../../settings/WorkspaceSettingsContext'

type TrashEntityType = ArchivedRecordApiRecord['entityType']

const ENTITY_LABELS: Record<TrashEntityType, string> = {
  student: 'Student',
  lead: 'Enquiry',
  application: 'Application',
  task: 'Task',
  document: 'Document',
}

const RESTORE_PERMISSION_PREFIX: Record<Exclude<TrashEntityType, 'document'>, string> = {
  student: 'students.update.',
  lead: 'leads.update.',
  application: 'applications.update.',
  task: 'tasks.update.',
}

export default function ArchivePanel({ embedded = false }: { embedded?: boolean }) {
  const { state } = useAuth()
  const { formatDateTime } = useWorkspaceSettings()
  const [entityFilter, setEntityFilter] = useState<'' | TrashEntityType>('')
  const [searchInput, setSearchInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)
  const [meta, setMeta] = useState({ page: 1, pageSize: 25, total: 0, totalPages: 1 })
  const [rows, setRows] = useState<ArchivedRecordApiRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [migrationNotice, setMigrationNotice] = useState('')

  const [pendingDelete, setPendingDelete] = useState<ArchivedRecordApiRecord | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [emptyModalOpen, setEmptyModalOpen] = useState(false)
  const [emptyConfirmText, setEmptyConfirmText] = useState('')
  const [emptying, setEmptying] = useState(false)

  const user = state.user
  const isAdmin = user?.roles.some((r) => r.key === 'admin') ?? false
  const isEmployeeOnly =
    Boolean(user && user.roles.length > 0 && user.roles.every((r) => r.key === 'employee'))
  const perms = useMemo(() => user?.permissions ?? [], [user?.permissions])

  const availableFilters = useMemo(() => {
    const items: { value: TrashEntityType; label: string }[] = []
    if (isAdmin || perms.includes('students.view')) {
      items.push({ value: 'student', label: 'Students' })
    }
    if (!isEmployeeOnly && (isAdmin || perms.includes('leads.view'))) {
      items.push({ value: 'lead', label: 'Enquiries' })
    }
    if (isAdmin || perms.includes('applications.view')) {
      items.push({ value: 'application', label: 'Applications' })
    }
    if (isAdmin || perms.includes('tasks.view')) {
      items.push({ value: 'task', label: 'Tasks' })
    }
    if (isAdmin || perms.includes('documents.view')) {
      items.push({ value: 'document', label: 'Documents' })
    }
    return items
  }, [isAdmin, isEmployeeOnly, perms])

  const canRestore = useCallback(
    (entityType: TrashEntityType) => {
      if (isAdmin) return true
      if (entityType === 'document') {
        return perms.includes('documents.delete')
      }
      const prefix = RESTORE_PERMISSION_PREFIX[entityType]
      return perms.some((key) => key.startsWith(prefix))
    },
    [isAdmin, perms],
  )

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiClient.listArchived({
        entityType: entityFilter || undefined,
        search: searchQuery || undefined,
        page,
        pageSize: 25,
      })
      setRows(res.data)
      setMeta(res.meta)
      setMigrationNotice(res.documentMigrationPending && res.notice ? res.notice : '')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load Trash. Please try again.',
      )
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [entityFilter, searchQuery, page])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(1)
      setSearchQuery(searchInput.trim())
    }, 250)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  async function handleRestore(item: ArchivedRecordApiRecord) {
    setBusyId(`${item.entityType}:${item.id}`)
    setError('')
    setNotice('')
    try {
      const result = await apiClient.restoreRecord(item.entityType, item.id)
      if (result?.parentArchived) {
        setNotice(
          `Restored "${item.title}". Note: its parent student is still in Trash — restore that student too so this record appears in active views.`,
        )
      } else if (result?.linkedRecordArchived) {
        const linkedLabel =
          result.linkedEntityType === 'lead' ? 'originating enquiry' : 'converted student'
        const refSuffix = result.linkedEntityReference
          ? ` (${result.linkedEntityReference})`
          : ''
        setNotice(
          `Restored "${item.title}". Its linked ${linkedLabel}${refSuffix} is still in Trash, and the relationship has been preserved.`,
        )
      } else {
        setNotice(`Restored "${item.title}" to its original list.`)
      }
      if (rows.length === 1 && page > 1) {
        setPage((p) => Math.max(1, p - 1))
      } else {
        await load()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not restore record.')
      await load()
    } finally {
      setBusyId('')
    }
  }

  async function handleConfirmPermanentDelete() {
    if (!pendingDelete) return
    setDeleting(true)
    setError('')
    setNotice('')
    try {
      const res = await apiClient.permanentlyDeleteRecord(
        pendingDelete.entityType,
        pendingDelete.id,
      )
      const label = pendingDelete.title
      setPendingDelete(null)
      setNotice(
        res.fileCleanupWarning
          ? `Permanently deleted "${label}". Note: the stored file could not be removed automatically and should be checked on the server.`
          : `Permanently deleted "${label}".`,
      )
      if (rows.length === 1 && page > 1) {
        setPage((p) => Math.max(1, p - 1))
      } else {
        await load()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not permanently delete record.')
      setPendingDelete(null)
      await load()
    } finally {
      setDeleting(false)
    }
  }

  async function handleConfirmEmptyTrash() {
    if (emptyConfirmText.trim().toUpperCase() !== 'EMPTY TRASH') return
    setEmptying(true)
    setError('')
    setNotice('')
    try {
      const res = await apiClient.emptyTrash({
        entityType: entityFilter || undefined,
        confirm: 'EMPTY_TRASH',
      })
      setEmptyModalOpen(false)
      setEmptyConfirmText('')
      const parts = [`Deleted ${res.deletedCount} record(s)`]
      if (res.skippedCount > 0) {
        parts.push(
          `skipped ${res.skippedCount} record(s) still linked to active or remaining records`,
        )
      }
      if (res.fileCleanupWarnings > 0) {
        parts.push(`${res.fileCleanupWarnings} stored file(s) need server cleanup`)
      }
      setNotice(`${parts.join('; ')}.`)
      setPage(1)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not empty Trash.')
      setEmptyModalOpen(false)
    } finally {
      setEmptying(false)
    }
  }

  const content = (
    <>
      <section className="pel-table-card" style={{ padding: embedded ? 20 : 24 }}>
        <div
          className="leads-header"
          style={{
            marginBottom: 16,
            gap: 12,
            flexWrap: 'wrap',
            alignItems: 'flex-end',
          }}
        >
          <div>
            {!embedded && <p className="pel-panel-eyebrow">RECYCLE BIN</p>}
            <h2 style={{ margin: 0, fontSize: embedded ? 18 : 22 }}>
              {embedded ? 'Trash' : 'Deleted records'}
            </h2>
            <p className="pel-muted-note" style={{ margin: '4px 0 0' }}>
              {meta.total === 1
                ? '1 deleted record in your permitted scope.'
                : `${meta.total} deleted records in your permitted scope.`}{' '}
              Soft-deleted records preserve all linked relationships until restored or permanently deleted.
            </p>
          </div>
          <div className="leads-header-actions" style={{ flexWrap: 'wrap', gap: 8 }}>
            <input
              aria-label="Search Trash"
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name or reference…"
              style={{ minWidth: 200 }}
              type="search"
              value={searchInput}
            />
            <select
              aria-label="Filter Trash by record type"
              onChange={(e) => {
                setPage(1)
                setEntityFilter(e.target.value as '' | TrashEntityType)
              }}
              value={entityFilter}
            >
              <option value="">All types</option>
              {availableFilters.map((filter) => (
                <option key={filter.value} value={filter.value}>
                  {filter.label}
                </option>
              ))}
            </select>
            <button className="pel-secondary-action" onClick={() => void load()} type="button">
              Refresh
            </button>
            {isAdmin && meta.total > 0 && (
              <button
                className="pel-danger-action"
                onClick={() => {
                  setEmptyConfirmText('')
                  setEmptyModalOpen(true)
                }}
                type="button"
              >
                {entityFilter ? `Empty ${ENTITY_LABELS[entityFilter]}s` : 'Empty Trash'}
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="pel-inline-alert is-error" role="alert" style={{ marginBottom: 12 }}>
            {error}
          </div>
        )}
        {migrationNotice && (
          <div className="pel-inline-alert" role="status" style={{ marginBottom: 12 }}>
            {migrationNotice}
          </div>
        )}
        {notice && (
          <div className="pel-inline-alert is-success" role="status" style={{ marginBottom: 12 }}>
            {notice}
          </div>
        )}

        {loading ? (
          <div className="pel-empty-state">
            <strong>Loading Trash…</strong>
          </div>
        ) : rows.length === 0 ? (
          <div className="pel-empty-state">
            <strong>Trash is empty.</strong>
            <p>
              {searchQuery || entityFilter
                ? 'No deleted records match the current filter.'
                : 'Deleted records within your access scope will appear here for safe recovery.'}
            </p>
          </div>
        ) : (
          <>
            <div className="pel-table-wrap">
              <table className="pel-data-table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Record / Reference</th>
                    <th>Deleted by</th>
                    <th>Deleted date</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((item) => {
                    const rowKey = `${item.entityType}:${item.id}`
                    const isBusy = busyId === rowKey
                    return (
                      <tr key={rowKey}>
                        <td>
                          <span className="pel-status-badge subtle">
                            {ENTITY_LABELS[item.entityType]}
                          </span>
                        </td>
                        <td>
                          <strong>{item.title}</strong>
                          <small>{item.subtitle}</small>
                          {item.parentArchived && (
                            <small style={{ color: 'var(--color-warning, #b45309)', display: 'block', marginTop: 2 }}>
                              {item.entityType === 'task'
                                ? 'Linked student or application is also in Trash'
                                : 'Parent student is also in Trash'}
                            </small>
                          )}
                          {!item.parentArchived && item.linkedRecordArchived && (
                            <small style={{ color: 'var(--color-warning, #b45309)', display: 'block', marginTop: 2 }}>
                              Linked {item.linkedEntityType === 'lead' ? 'originating enquiry' : 'converted student'}
                              {item.linkedEntityReference ? ` (${item.linkedEntityReference})` : ''} is also in Trash
                            </small>
                          )}
                        </td>
                        <td>{item.archivedByName ?? 'Unknown'}</td>
                        <td>{formatDateTime(item.archivedAt)}</td>
                        <td>
                          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                            {canRestore(item.entityType) ? (
                              <button
                                className="pel-link-btn"
                                disabled={isBusy}
                                onClick={() => void handleRestore(item)}
                                type="button"
                              >
                                {isBusy ? 'Restoring…' : 'Restore'}
                              </button>
                            ) : (
                              <span className="pel-muted-note">Read only</span>
                            )}
                            {isAdmin && (
                              <button
                                className="pel-link-btn"
                                disabled={isBusy}
                                onClick={() => setPendingDelete(item)}
                                style={{ color: 'var(--color-danger, #b91c1c)' }}
                                type="button"
                              >
                                Delete permanently
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {meta.totalPages > 1 && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginTop: 16,
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <span className="pel-muted-note">
                  Page {meta.page} of {meta.totalPages} · {meta.total} total
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="pel-secondary-action"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    type="button"
                  >
                    Previous
                  </button>
                  <button
                    className="pel-secondary-action"
                    disabled={page >= meta.totalPages}
                    onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                    type="button"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {pendingDelete && (
        <div
          aria-label={`Permanently delete ${pendingDelete.title}`}
          aria-modal="true"
          className="pel-modal-backdrop"
          role="dialog"
        >
          <div className="pel-modal-panel" style={{ maxWidth: 460 }}>
            <div className="pel-modal-header">
              <div>
                <p className="pel-panel-eyebrow">IRREVERSIBLE ACTION</p>
                <h2>Delete permanently?</h2>
              </div>
              <button
                aria-label="Close dialog"
                className="pel-icon-button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                type="button"
              >
                ×
              </button>
            </div>
            <p>
              <strong>{pendingDelete.title}</strong> ({ENTITY_LABELS[pendingDelete.entityType]})
              will be permanently erased from the database
              {pendingDelete.entityType === 'document' ? ' along with its stored file' : ''}.
              This action cannot be undone.
            </p>
            <p className="pel-muted-note">
              {pendingDelete.entityType === 'application'
                ? 'This application can be deleted independently of its student. Optional links from documents or tasks will be detached without deleting those records.'
                : pendingDelete.entityType === 'task'
                  ? 'This task can be deleted independently of its student or application. Shared follow-ups remain attached to their student or enquiry; task-only follow-ups are removed.'
                  : pendingDelete.entityType === 'student'
                    ? 'Any linked applications, documents, or tasks must be permanently deleted first. Converted enquiry links and shared follow-ups are safely unlinked without deleting unrelated records.'
                    : 'Linked records are never automatically cascade-deleted. If required dependent records still reference this item, deletion will be safely blocked.'}
            </p>
            <div className="pel-modal-actions">
              <button
                className="pel-secondary-action"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="pel-danger-action"
                disabled={deleting}
                onClick={() => void handleConfirmPermanentDelete()}
                type="button"
              >
                {deleting ? 'Deleting…' : 'Delete permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      {emptyModalOpen && (
        <div
          aria-label="Confirm emptying Trash"
          aria-modal="true"
          className="pel-modal-backdrop"
          role="dialog"
        >
          <div className="pel-modal-panel" style={{ maxWidth: 480 }}>
            <div className="pel-modal-header">
              <div>
                <p className="pel-panel-eyebrow">ADMINISTRATOR ACTION</p>
                <h2>
                  {entityFilter
                    ? `Empty trashed ${ENTITY_LABELS[entityFilter]}s?`
                    : 'Empty Trash?'}
                </h2>
              </div>
              <button
                aria-label="Close dialog"
                className="pel-icon-button"
                disabled={emptying}
                onClick={() => setEmptyModalOpen(false)}
                type="button"
              >
                ×
              </button>
            </div>
            <p>
              This will permanently erase eligible trashed records
              {entityFilter ? ` of type ${ENTITY_LABELS[entityFilter]}` : ''} and any associated stored document files.
              Records that are still linked to other records will be safely skipped.
            </p>
            <label className="pel-field" style={{ display: 'block', marginTop: 12 }}>
              <span>
                Type <strong>EMPTY TRASH</strong> to confirm
              </span>
              <input
                autoComplete="off"
                onChange={(e) => setEmptyConfirmText(e.target.value)}
                placeholder="EMPTY TRASH"
                value={emptyConfirmText}
              />
            </label>
            <div className="pel-modal-actions">
              <button
                className="pel-secondary-action"
                disabled={emptying}
                onClick={() => setEmptyModalOpen(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="pel-danger-action"
                disabled={emptying || emptyConfirmText.trim().toUpperCase() !== 'EMPTY TRASH'}
                onClick={() => void handleConfirmEmptyTrash()}
                type="button"
              >
                {emptying ? 'Emptying…' : 'Confirm Empty Trash'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )

  if (embedded) {
    return content
  }

  return (
    <div className="pel-module-shell">
      <header className="leads-header">
        <div>
          <p className="pel-panel-eyebrow">WORKSPACE RECOVERY</p>
          <h1>Trash</h1>
          <p>Review, restore, or permanently remove deleted students, enquiries, applications, tasks, and documents.</p>
        </div>
      </header>
      {content}
    </div>
  )
}
