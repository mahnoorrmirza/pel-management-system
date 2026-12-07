import { useEffect, useRef, useState } from 'react'
import Icon from '../../components/Icon'
import { formatSystemDateTime } from '../settings/systemSettingsData'
import {
  notificationDataEvents,
  refreshNotifications,
  saveNotifications,
  type AppNotification,
} from './notificationsData'
import type { SearchPage } from './globalSearchData'

type NotificationCenterProps = {
  onOpenRecord: (page: SearchPage, id: string) => void
}

function NotificationCenter({ onOpenRecord }: NotificationCenterProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [error, setError] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const refresh = () => {
      const loaded = refreshNotifications()
      setNotifications(loaded.store.notifications)
      setError(loaded.error ?? '')
    }
    refresh()
    const events = notificationDataEvents()
    events.forEach((event) => window.addEventListener(event, refresh))
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false)
    }
    window.addEventListener('pointerdown', closeOnOutsideClick)
    window.addEventListener('keydown', closeOnEscape)
    const timer = window.setInterval(refresh, 60_000)
    return () => {
      events.forEach((event) => window.removeEventListener(event, refresh))
      window.removeEventListener('pointerdown', closeOnOutsideClick)
      window.removeEventListener('keydown', closeOnEscape)
      window.clearInterval(timer)
    }
  }, [])

  const unreadCount = notifications.filter((notification) => !notification.read).length

  function persist(updated: AppNotification[]) {
    try {
      const store = saveNotifications(updated)
      setNotifications(store.notifications)
      setError('')
    } catch (caught) {
      setError(
        caught instanceof Error
          ? `Notification changes could not be saved: ${caught.message}`
          : 'Notification changes could not be saved to browser storage.',
      )
    }
  }

  function markRead(notification: AppNotification) {
    if (notification.read) return
    persist(
      notifications.map((item) =>
        item.id === notification.id ? { ...item, read: true } : item,
      ),
    )
  }

  return (
    <div className="notification-center" ref={containerRef}>
      <button
        aria-expanded={isOpen}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        className="notification-button"
        onClick={() => setIsOpen((open) => !open)}
        type="button"
      >
        <Icon name="bell" size={20} />
        {unreadCount > 0 && (
          <span className="notification-count">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
      {isOpen && (
        <section
          aria-label="Notification center"
          className="notification-panel"
        >
          <header className="notification-panel-heading">
            <div>
              <h2>Notifications</h2>
              <span>{unreadCount} unread</span>
            </div>
            <button
              className="notification-mark-all"
              disabled={unreadCount === 0}
              onClick={() =>
                persist(notifications.map((item) => ({ ...item, read: true })))
              }
              type="button"
            >
              Mark all read
            </button>
          </header>
          {error && <div className="notification-error" role="alert">{error}</div>}
          {notifications.length === 0 ? (
            <div className="notification-empty">
              <strong>You&apos;re all caught up</strong>
              <span>New assignments and reminders will appear here.</span>
            </div>
          ) : (
            <div className="notification-list">
              {notifications.map((item) => (
                <article
                  className={`notification-item${item.read ? '' : ' notification-unread'}`}
                  key={item.id}
                >
                  <button
                    className="notification-item-open"
                    onClick={() => {
                      markRead(item)
                      setIsOpen(false)
                      onOpenRecord(item.page, item.recordId)
                    }}
                    type="button"
                  >
                    <span className="notification-item-type">
                      {item.kind.replaceAll('-', ' ')}
                    </span>
                    <strong>{item.title}</strong>
                    <span className="notification-description">{item.description}</span>
                    <time dateTime={item.createdAt}>
                      {formatSystemDateTime(item.createdAt)}
                    </time>
                  </button>
                  <div className="notification-item-actions">
                    {!item.read && (
                      <button
                        aria-label={`Mark as read: ${item.title}`}
                        onClick={() => markRead(item)}
                        title="Mark as read"
                        type="button"
                      >
                        ✓
                      </button>
                    )}
                    <button
                      aria-label={`Delete notification: ${item.title}`}
                      onClick={() =>
                        persist(notifications.filter((record) => record.id !== item.id))
                      }
                      title="Delete notification"
                      type="button"
                    >
                      ×
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
          <footer className="notification-panel-footer">
            <span>In-app demo notifications · Saved in this browser</span>
            {notifications.length > 0 && (
              <button
                onClick={() => persist([])}
                type="button"
              >
                Clear all
              </button>
            )}
          </footer>
        </section>
      )}
    </div>
  )
}

export default NotificationCenter
