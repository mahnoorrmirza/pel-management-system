import { useCallback, useEffect, useRef, useState } from 'react'
import { apiClient, ApiError, type NotificationApiRecord } from '../../api/apiClient'
import Icon from '../../components/Icon'
import type { SearchPage } from './types'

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
  const [items, setItems] = useState<NotificationApiRecord[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)

  const loadNotifications = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await apiClient.listNotifications({ page: 1, pageSize: 20 })
      setItems(response.data)
      setUnreadCount(response.unreadCount)
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 403) {
        setItems([])
        setUnreadCount(0)
      } else {
        setError('Couldn’t load notifications right now.')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isOpen) return
    const timer = window.setTimeout(() => {
      void loadNotifications()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [isOpen, loadNotifications])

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

  async function handleOpenItem(item: NotificationApiRecord) {
    if (!item.isRead) {
      try {
        await apiClient.markNotificationRead(item.id)
        setItems((prev) =>
          prev.map((row) =>
            row.id === item.id
              ? { ...row, isRead: true, readAt: new Date().toISOString() }
              : row,
          ),
        )
        setUnreadCount((count) => Math.max(0, count - 1))
      } catch {
        setError('Couldn’t mark that notification as read.')
        return
      }
    }

    const page = item.entityType ? ENTITY_PAGE_MAP[item.entityType] : undefined
    if (page && item.entityId) {
      setIsOpen(false)
      onOpenRecord(page, item.entityId)
    }
  }

  async function handleMarkAllRead() {
    setError('')
    try {
      await apiClient.markAllNotificationsRead()
      const nowIso = new Date().toISOString()
      setItems((prev) => prev.map((row) => ({ ...row, isRead: true, readAt: nowIso })))
      setUnreadCount(0)
    } catch {
      setError('Couldn’t mark notifications as read.')
    }
  }

  return (
    <div className="notification-center" ref={containerRef}>
      <button
        aria-expanded={isOpen}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        className="notification-button"
        onClick={() => setIsOpen((open) => !open)}
        type="button"
      >
        <Icon name="bell" size={20} />
        {unreadCount > 0 && (
          <span className="notification-badge" aria-hidden="true">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
      {isOpen && (
        <section aria-label="Notifications" className="notification-panel">
          <header className="notification-panel-heading">
            <div>
              <h2>Notifications</h2>
              <span>{unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}</span>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {unreadCount > 0 && (
                <button
                  className="notification-mark-all"
                  onClick={() => void handleMarkAllRead()}
                  type="button"
                >
                  Mark all read
                </button>
              )}
              <button
                className="notification-mark-all"
                onClick={() => void loadNotifications()}
                type="button"
              >
                Refresh
              </button>
            </div>
          </header>
          {error && <div className="notification-error" role="alert">{error}</div>}
          {loading ? (
            <div className="notification-empty">
              <strong>Loading…</strong>
            </div>
          ) : items.length === 0 ? (
            <div className="notification-empty">
              <strong>You’re all caught up.</strong>
              <span>No notifications right now.</span>
            </div>
          ) : (
            <div className="notification-list">
              {items.map((item) => {
                const page = item.entityType ? ENTITY_PAGE_MAP[item.entityType] : undefined
                return (
                  <article
                    className={`notification-item${item.isRead ? '' : ' is-unread'}`}
                    key={item.id}
                  >
                    <button
                      className="notification-item-open"
                      onClick={() => void handleOpenItem(item)}
                      type="button"
                    >
                      <span className="notification-item-type">
                        {item.entityType ?? 'Update'}
                        {!item.isRead ? ' · Unread' : ''}
                      </span>
                      <strong>{item.title}</strong>
                      <span className="notification-description">{item.message}</span>
                      {page && item.entityId && (
                        <span className="notification-description">Open {page}</span>
                      )}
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
