import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  apiClient,
  type ArchivedRecordApiRecord,
  type FavoriteApiRecord,
  type RecentRecordViewApiRecord,
  type SavedFilterApiRecord,
} from '../api/apiClient'
import type { SearchPage } from '../features/global-search/types'
import './WorkspaceBar.css'

const ENTITY_TO_PAGE: Record<FavoriteApiRecord['entityType'], SearchPage> = {
  Student: 'Students',
  Lead: 'Leads & Enquiries',
  Application: 'Applications',
  Document: 'Documents',
  Task: 'Tasks & Follow-ups',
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

export function SavedFiltersBar({
  module,
  currentFilters,
  onApply,
}: {
  module: SavedFilterApiRecord['module']
  currentFilters: Record<string, string>
  onApply: (filters: Record<string, string>) => void
}) {
  const [filters, setFilters] = useState<SavedFilterApiRecord[]>([])
  const [savingOpen, setSavingOpen] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const rows = await apiClient.listSavedFilters(module)
      setFilters(rows)
    } catch {
      setFilters([])
    }
  }, [module])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const hasActiveValues = Object.values(currentFilters).some((v) => v.trim() !== '')

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    setBusy(true)
    setError('')
    try {
      const created = await apiClient.createSavedFilter({
        module,
        name: trimmed,
        filters: currentFilters,
      })
      setFilters((prev) => [created, ...prev])
      setName('')
      setSavingOpen(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save filter.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(id: string) {
    setError('')
    try {
      await apiClient.deleteSavedFilter(id)
      setFilters((prev) => prev.filter((item) => item.id !== id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete saved filter.')
    }
  }

  function applySaved(item: SavedFilterApiRecord) {
    const normalized: Record<string, string> = {}
    if (item.filters && typeof item.filters === 'object') {
      for (const [k, v] of Object.entries(item.filters)) {
        normalized[k] = typeof v === 'string' ? v : ''
      }
    }
    onApply(normalized)
  }

  return (
    <div className="ws-saved-filters" aria-label="Saved filters">
      <div className="ws-saved-filters-row">
        <span className="ws-saved-label">Saved views:</span>
        {filters.length === 0 && !savingOpen && (
          <span className="ws-saved-empty">None yet</span>
        )}
        {filters.map((item) => (
          <span className="ws-filter-chip" key={item.id}>
            <button
              className="ws-filter-chip-apply"
              onClick={() => applySaved(item)}
              type="button"
            >
              {item.name}
            </button>
            <button
              aria-label={`Delete saved filter ${item.name}`}
              className="ws-filter-chip-remove"
              onClick={() => void handleDelete(item.id)}
              type="button"
            >
              ×
            </button>
          </span>
        ))}
        {!savingOpen && (
          <button
            className="ws-save-trigger"
            disabled={!hasActiveValues}
            onClick={() => {
              setError('')
              setSavingOpen(true)
            }}
            title={hasActiveValues ? 'Save current filters' : 'Apply a filter first to save it'}
            type="button"
          >
            + Save current view
          </button>
        )}
      </div>

      {savingOpen && (
        <form className="ws-save-form" onSubmit={handleSave}>
          <input
            aria-label="Saved filter name"
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. UK September drafts"
            required
            value={name}
          />
          <button className="pel-primary-action" disabled={busy} type="submit">
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button
            className="pel-secondary-action"
            onClick={() => {
              setSavingOpen(false)
              setName('')
            }}
            type="button"
          >
            Cancel
          </button>
        </form>
      )}
      {error && (
        <p className="ws-inline-error" role="alert">
          {error}
        </p>
      )}
    </div>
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
        Archive
      </button>
      {confirmOpen && (
        <div
          aria-modal="true"
          className="pel-modal-backdrop"
          role="dialog"
          aria-label={`Archive ${label}`}
        >
          <div className="pel-modal-panel" style={{ maxWidth: 440 }}>
            <div className="pel-modal-header">
              <div>
                <p className="pel-panel-eyebrow">SAFE ARCHIVE</p>
                <h2>Archive this record?</h2>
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
              <strong>{label}</strong> will be moved to Archive. You can restore it
              at any time under <strong>Settings → Archived records</strong>.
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
                className="pel-primary-action"
                disabled={busy}
                onClick={() => void confirmArchive()}
                type="button"
              >
                {busy ? 'Archiving…' : 'Confirm archive'}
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
              const allowed = allowedPages.has(page)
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
        </div>
        {recent.length === 0 ? (
          <p className="pel-muted-note">Records you open will appear here.</p>
        ) : (
          <ul className="ws-quick-list">
            {recent.map((item) => {
              const page = ENTITY_TO_PAGE[item.entityType]
              const allowed = allowedPages.has(page)
              return (
                <li key={item.id}>
                  <button
                    disabled={!allowed}
                    onClick={() => onOpenRecord(page, item.entityId)}
                    type="button"
                  >
                    <span>
                      <strong>{item.label}</strong>
                      <small>
                        {item.entityType} · {new Date(item.viewedAt).toLocaleDateString()}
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
    </section>
  )
}
