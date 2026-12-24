import { useCallback, useEffect, useRef, useState } from 'react'
import { apiClient, ApiError } from '../../api/apiClient'
import Icon from '../../components/Icon'
import type { SearchPage } from './types'

type ActivityItem = {
  id: string
  action: string
  entityType: string
  entityId: string | null
  createdAt: string
  actor: { id: string; firstName: string; lastName: string; email: string } | null
}

type NotificationCenterProps = {
  onOpenRecord: (page: SearchPage, id: string) => void
}

const ENTITY_PAGE_MAP: Record<string, SearchPage> = {
  Student: 'Students',
  Lead: 'Leads & Enquiries',
  Application: 'Applications',
  Document: 'Documents',
  Task: 'Tasks & Follow-ups',
  User: 'Employees',
}

function NotificationCenter({ onOpenRecord }: NotificationCenterProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [items, setItems] = useState<ActivityItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)

  const loadActivity = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await apiClient.listActivity({ page: 1, pageSize: 15 })
      setItems(response.data)
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 403) {
        setItems([])
      } else {
        setError('Couldn’t load recent activity right now.')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isOpen) return
    const timer = window.setTimeout(() => {
      void loadActivity()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [isOpen, loadActivity])

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false)
    }
    const closeEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false)
    }
    window.addEventListener('pointerdown', closeOutside)
    window.addEventListener('keydown', closeEscape)
    return () => {
      window.removeEventListener('pointerdown', closeOutside)
      window.removeEventListener('keydown', closeEscape)
    }
  }, [])

  return (
    <div className="notification-center" ref={containerRef}>
      <button
        aria-expanded={isOpen}
        aria-label="Recent activity"
        className="notification-button"
        onClick={() => setIsOpen((open) => !open)}
        type="button"
      >
        <Icon name="bell" size={20} />
      </button>
      {isOpen && (
        <section aria-label="Recent activity" className="notification-panel">
          <header className="notification-panel-heading">
            <div>
              <h2>Activity feed</h2>
              <span>Live updates from the database</span>
            </div>
            <button
              className="notification-mark-all"
              onClick={() => void loadActivity()}
              type="button"
            >
              Refresh
            </button>
          </header>
          {error && <div className="notification-error" role="alert">{error}</div>}
          {loading ? (
            <div className="notification-empty">
              <strong>Loading…</strong>
            </div>
          ) : items.length === 0 ? (
            <div className="notification-empty">
              <strong>You’re all caught up.</strong>
              <span>No recent activity to show yet.</span>
            </div>
          ) : (
            <div className="notification-list">
              {items.map((item) => {
                const page = ENTITY_PAGE_MAP[item.entityType]
                const actorName = item.actor
                  ? `${item.actor.firstName} ${item.actor.lastName}`
                  : 'System'
                return (
                  <article className="notification-item" key={item.id}>
                    <button
                      className="notification-item-open"
                      disabled={!page || !item.entityId}
                      onClick={() => {
                        if (page && item.entityId) {
                          setIsOpen(false)
                          onOpenRecord(page, item.entityId)
                        }
                      }}
                      type="button"
                    >
                      <span className="notification-item-type">{item.entityType}</span>
                      <strong>{item.action.replaceAll('.', ' ').replaceAll('_', ' ')}</strong>
                      <span className="notification-description">By {actorName}</span>
                      <time dateTime={item.createdAt}>
                        {new Date(item.createdAt).toLocaleString()}
                      </time>
                    </button>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}
    </div>
  )
}

export default NotificationCenter
