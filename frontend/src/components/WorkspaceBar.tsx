import { useEffect, useState } from 'react'
import {
  apiClient,
  type ArchivedRecordApiRecord,
  type FavoriteApiRecord,
  type RecentRecordViewApiRecord,
} from '../api/apiClient'
import type { SearchPage } from '../features/global-search/types'
import './WorkspaceBar.css'

const ENTITY_TO_PAGE: Record<FavoriteApiRecord['entityType'], SearchPage> = {
  Student: 'Students',
  Lead: 'Enquiries',
  Application: 'Applications',
  Document: 'Documents',
  Task: 'My Tasks',
}

export function FavoriteToggleButton({
  entityType,
  entityId,
  label,
}: {
  entityType: FavoriteApiRecord['entityType']
  entityId: string
  label?: string
}) {
  const [favorited, setFavorited] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void apiClient
      .listFavorites(entityType)
      .then((rows) => {
        if (!active) return
        setFavorited(rows.some((row) => row.entityId === entityId))
      })
      .catch(() => {
        // Keep button usable even if workspace tables are not yet migrated
      })
    return () => {
      active = false
    }
  }, [entityType, entityId])

  async function toggle() {
    setBusy(true)
    setError('')
    try {
      const res = await apiClient.toggleFavorite({ entityType, entityId, label })
      setFavorited(res.favorited)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update favourite.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <span className="ws-inline-action">
      <button
        aria-pressed={favorited}
        className={`pel-secondary-action ws-fav-btn${favorited ? ' is-active' : ''}`}
        disabled={busy}
        onClick={() => void toggle()}
        type="button"
      >
        <span aria-hidden="true">{favorited ? '★' : '☆'}</span>{' '}
        {favorited ? 'Saved' : 'Favourite'}
      </button>
      {error && (
        <span className="ws-inline-error" role="alert">
          {error}
        </span>
      )}
    </span>
  )
}

export function ArchiveActionButton({
  entityType,
  entityId,
  label,
  onArchived,
}: {
  entityType: ArchivedRecordApiRecord['entityType']
  entityId: string
  label: string
  onArchived: () => void
}) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function confirmArchive() {
    setBusy(true)
    setError('')
    try {
      await apiClient.archiveRecord(entityType, entityId)
      setConfirmOpen(false)
      onArchived()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not archive this record.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        className="pel-secondary-action ws-archive-btn"
        onClick={() => {
          setError('')
          setConfirmOpen(true)
        }}
        type="button"
      >
        Move to Trash
      </button>
      {confirmOpen && (
        <div
          aria-modal="true"
          className="pel-modal-backdrop"
          role="dialog"
          aria-label={`Move ${label} to Trash`}
        >
          <div className="pel-modal-panel" style={{ maxWidth: 440 }}>
            <div className="pel-modal-header">
              <div>
                <p className="pel-panel-eyebrow">MOVE TO TRASH</p>
                <h2>Move this record to Trash?</h2>
              </div>
              <button
                className="pel-icon-button"
                onClick={() => setConfirmOpen(false)}
                type="button"
              >
                ×
              </button>
            </div>
            <p>
              <strong>{label}</strong> will be moved to <strong>Trash</strong>. Linked records
              are preserved, and you can restore it at any time from <strong>Settings → Trash</strong>.
            </p>
            {error && (
              <div className="pel-inline-alert is-error" role="alert">
                {error}
              </div>
            )}
            <div className="pel-modal-actions">
              <button
                className="pel-secondary-action"
                disabled={busy}
                onClick={() => setConfirmOpen(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="pel-danger-action"
                disabled={busy}
                onClick={() => void confirmArchive()}
                type="button"
              >
                {busy ? 'Moving…' : 'Move to Trash'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export function WorkspaceQuickPanel({
  allowedPages,
  onOpenRecord,
}: {
  allowedPages: Set<string>
  onOpenRecord: (page: SearchPage, id: string) => void
}) {
  const [favorites, setFavorites] = useState<FavoriteApiRecord[]>([])
  const [recent, setRecent] = useState<RecentRecordViewApiRecord[]>([])
  const [loaded, setLoaded] = useState(false)
  const [confirmClearOpen, setConfirmClearOpen] = useState(false)
  const [clearingRecent, setClearingRecent] = useState(false)
  const [clearError, setClearError] = useState('')

  useEffect(() => {
    let active = true
    void Promise.allSettled([
      apiClient.listFavorites(),
      apiClient.listRecentRecords(),
    ]).then(([favRes, recRes]) => {
      if (!active) return
      if (favRes.status === 'fulfilled') setFavorites(favRes.value.slice(0, 6))
      if (recRes.status === 'fulfilled') setRecent(recRes.value.slice(0, 6))
      setLoaded(true)
    })
    return () => {
      active = false
    }
  }, [])

  async function handleConfirmClearRecent() {
    setClearingRecent(true)
    setClearError('')
    try {
      await apiClient.clearRecentRecords()
      setRecent([])
      setConfirmClearOpen(false)
    } catch (err) {
      setClearError(
        err instanceof Error ? err.message : 'Could not clear recently viewed records.',
      )
    } finally {
      setClearingRecent(false)
    }
  }

  if (!loaded) return null

  return (
    <section className="ws-quick-grid" aria-label="Pinned and recent records">
      <div className="panel ws-quick-card">
        <div className="panel-heading">
          <div>
            <h2>Favourites</h2>
            <p>Your pinned records across the workspace</p>
          </div>
        </div>
        {favorites.length === 0 ? (
          <p className="pel-muted-note">No favourite records pinned yet.</p>
        ) : (
          <ul className="ws-quick-list">
            {favorites.map((item) => {
              const page = ENTITY_TO_PAGE[item.entityType]
              const allowed =
                page === 'Documents'
                  ? allowedPages.has('Students')
                  : allowedPages.has(page)
              return (
                <li key={item.id}>
                  <button
                    disabled={!allowed}
                    onClick={() => onOpenRecord(page, item.entityId)}
                    type="button"
                  >
                    <span>
                      <strong>{item.label}</strong>
                      <small>{item.entityType}</small>
                    </span>
                    <span aria-hidden="true">→</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="panel ws-quick-card">
        <div className="panel-heading">
          <div>
            <h2>Recently viewed</h2>
            <p>Pick up right where you left off</p>
          </div>
          {recent.length > 0 && (
            <button
              className="text-button"
              onClick={() => {
                setClearError('')
                setConfirmClearOpen(true)
              }}
              type="button"
            >
              Clear
            </button>
          )}
        </div>
        {clearError && !confirmClearOpen && (
          <div className="pel-inline-alert is-error" role="alert" style={{ marginBottom: 10 }}>
            {clearError}
          </div>
        )}
        {recent.length === 0 ? (
          <p className="pel-muted-note">Records you open will appear here.</p>
        ) : (
          <ul className="ws-quick-list">
            {recent.map((item) => {
              const page = ENTITY_TO_PAGE[item.entityType]
              const allowed =
                page === 'Documents'
                  ? allowedPages.has('Students')
                  : allowedPages.has(page)
              return (
                <li key={item.id}>
                  <button
                    disabled={!allowed}
                    onClick={() => onOpenRecord(page, item.entityId)}
                    type="button"
                  >
                    <span>
                      <strong>{item.label}</strong>
                      <small title={new Date(item.viewedAt).toLocaleString()}>
                        {item.entityType} · {(() => {
                          const ts = Date.parse(item.viewedAt)
                          if (!Number.isFinite(ts)) return 'Recently'
                          const diffMins = Math.round((ts - Date.now()) / 60000)
                          const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
                          if (Math.abs(diffMins) < 1) return 'Just now'
                          if (Math.abs(diffMins) < 60) return rtf.format(diffMins, 'minute')
                          const diffHours = Math.round(diffMins / 60)
                          if (Math.abs(diffHours) < 24) return rtf.format(diffHours, 'hour')
                          return rtf.format(Math.round(diffHours / 24), 'day')
                        })()}
                      </small>
                    </span>
                    <span aria-hidden="true">→</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {confirmClearOpen && (
        <div
          aria-label="Clear recently viewed records"
          aria-modal="true"
          className="pel-modal-backdrop"
          role="dialog"
        >
          <div className="pel-modal-panel" style={{ maxWidth: 420 }}>
            <div className="pel-modal-header">
              <div>
                <p className="pel-panel-eyebrow">RECENTLY VIEWED</p>
                <h2>Clear recently viewed?</h2>
              </div>
              <button
                aria-label="Close dialog"
                className="pel-icon-button"
                onClick={() => setConfirmClearOpen(false)}
                type="button"
              >
                ×
              </button>
            </div>
            <p>
              This removes all records from your personal Recently viewed list. The underlying
              students, enquiries, applications, documents, and tasks are not affected.
            </p>
            {clearError && (
              <div className="pel-inline-alert is-error" role="alert">
                {clearError}
              </div>
            )}
            <div className="pel-modal-actions">
              <button
                className="pel-secondary-action"
                disabled={clearingRecent}
                onClick={() => setConfirmClearOpen(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="pel-danger-action"
                disabled={clearingRecent}
                onClick={() => void handleConfirmClearRecent()}
                type="button"
              >
                {clearingRecent ? 'Clearing…' : 'Clear list'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
