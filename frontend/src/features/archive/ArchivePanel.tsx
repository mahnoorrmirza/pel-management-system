import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiClient, type ArchivedRecordApiRecord } from '../../api/apiClient'
import { useAuth } from '../../auth/AuthContext'
import { useWorkspaceSettings } from '../../settings/WorkspaceSettingsContext'

const RESTORE_PERMISSION_PREFIX: Record<ArchivedRecordApiRecord['entityType'], string> = {
  student: 'students.update.',
  lead: 'leads.update.',
  application: 'applications.update.',
  task: 'tasks.update.',
}

export default function ArchivePanel() {
  const { state } = useAuth()
  const { formatDateTime } = useWorkspaceSettings()
  const [entityFilter, setEntityFilter] = useState('')
  const [rows, setRows] = useState<ArchivedRecordApiRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [restoringId, setRestoringId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const isAdmin = state.user?.roles.some((r) => r.key === 'admin') ?? false
  const perms = useMemo(() => state.user?.permissions ?? [], [state.user?.permissions])
  const canRestore = useCallback(
    (entityType: ArchivedRecordApiRecord['entityType']) => {
      if (isAdmin) return true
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
        page: 1,
        pageSize: 50,
      })
      setRows(res.data)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load archived records. Ensure the latest database migration has been applied.',
      )
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [entityFilter])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  async function handleRestore(item: ArchivedRecordApiRecord) {
    setRestoringId(item.id)
    setError('')
    setNotice('')
    try {
      await apiClient.restoreRecord(item.entityType, item.id)
      setRows((prev) => prev.filter((row) => !(row.entityType === item.entityType && row.id === item.id)))
      setNotice(`Restored "${item.title}". It is now visible in its active list again.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not restore record.')
    } finally {
      setRestoringId('')
    }
  }

  return (
    <section className="pel-table-card" style={{ padding: 24 }}>
      <div className="leads-header" style={{ marginBottom: 16 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18 }}>Archived records</h2>
          <p className="pel-muted-note" style={{ margin: '4px 0 0' }}>
            Safely archived students, enquiries, applications, and tasks can be restored here.
          </p>
        </div>
        <div className="leads-header-actions">
          <select
            aria-label="Filter archived records by type"
            onChange={(e) => setEntityFilter(e.target.value)}
            value={entityFilter}
          >
            <option value="">All types</option>
            <option value="student">Students</option>
            <option value="lead">Enquiries</option>
            <option value="application">Applications</option>
            <option value="task">Tasks</option>
          </select>
          <button className="pel-secondary-action" onClick={() => void load()} type="button">
            Refresh
          </button>
        </div>
      </div>

      {error && <div className="pel-inline-alert is-error" role="alert">{error}</div>}
      {notice && <div className="pel-inline-alert is-success" role="status">{notice}</div>}

      {loading ? (
        <div className="pel-empty-state"><strong>Loading archived records…</strong></div>
      ) : rows.length === 0 ? (
        <div className="pel-empty-state">
          <strong>No archived records.</strong>
          <p>Archived items in your access scope will appear here for safe recovery.</p>
        </div>
      ) : (
        <div className="pel-table-wrap">
          <table className="pel-data-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Record</th>
                <th>Archived</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => (
                <tr key={`${item.entityType}:${item.id}`}>
                  <td>
                    <span className="pel-status-badge subtle" style={{ textTransform: 'capitalize' }}>
                      {item.entityType}
                    </span>
                  </td>
                  <td>
                    <strong>{item.title}</strong>
                    <small>{item.subtitle}</small>
                  </td>
                  <td>{formatDateTime(item.archivedAt)}</td>
                  <td>
                    {canRestore(item.entityType) ? (
                      <button
                        className="pel-link-btn"
                        disabled={restoringId === item.id}
                        onClick={() => void handleRestore(item)}
                        type="button"
                      >
                        {restoringId === item.id ? 'Restoring…' : 'Restore'}
                      </button>
                    ) : (
                      <span className="pel-muted-note">Read only</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
