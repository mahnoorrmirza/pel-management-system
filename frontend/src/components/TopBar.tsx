import { useEffect, useRef, useState } from 'react'
import Icon from './Icon'
import GlobalSearch from '../features/global-search/GlobalSearch'
import NotificationCenter from '../features/global-search/NotificationCenter'
import { ThemeToggle } from './ThemeToggle'
import { getSessionRemainingSeconds } from '../auth/useSessionSecurity'
import type { SearchPage } from '../features/global-search/types'
import '../features/global-search/Module10.css'

function formatRemaining(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(clamped / 3600)
  const mins = Math.floor((clamped % 3600) / 60)
  const secs = clamped % 60
  if (hours > 0) {
    return `${hours}h ${String(mins).padStart(2, '0')}m`
  }
  return `${mins}:${String(secs).padStart(2, '0')}`
}

function SessionTimer({ compact = false }: { compact?: boolean }) {
  const [remaining, setRemaining] = useState(() => getSessionRemainingSeconds())

  useEffect(() => {
    const tick = () => setRemaining(getSessionRemainingSeconds())
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [])

  if (!remaining) return null
  const isLow =
    remaining.inactivitySeconds <= 5 * 60 || remaining.absoluteSeconds <= 10 * 60
  const effectiveLabel = formatRemaining(remaining.inactivitySeconds)
  const absoluteLabel = formatRemaining(remaining.absoluteSeconds)

  if (compact) {
    return (
      <div
        className="pel-muted-note"
        style={{
          padding: '6px 12px',
          fontSize: 12,
          borderBottom: '1px solid var(--border, rgba(15, 23, 42, 0.08))',
          color: isLow ? 'var(--bad, #b91c1c)' : undefined,
        }}
      >
        Idle timeout: <strong>{effectiveLabel}</strong>
        <br />
        Session limit: <strong>{absoluteLabel}</strong>
      </div>
    )
  }

  return (
    <span
      aria-label={`Session time remaining: ${effectiveLabel} until idle timeout, ${absoluteLabel} until session limit`}
      title={`Idle timeout in ${effectiveLabel} · Max session remaining: ${absoluteLabel}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        padding: '4px 9px',
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 600,
        fontVariantNumeric: 'tabular-nums',
        border: isLow
          ? '1px solid rgba(185, 28, 28, 0.35)'
          : '1px solid rgba(15, 23, 42, 0.12)',
        background: isLow
          ? 'rgba(185, 28, 28, 0.08)'
          : 'rgba(15, 23, 42, 0.04)',
        color: isLow ? 'var(--bad, #b91c1c)' : 'inherit',
        whiteSpace: 'nowrap',
      }}
    >
      <span aria-hidden="true">⏱</span>
      {effectiveLabel}
    </span>
  )
}

type TopBarProps = {
  onMenuClick: () => void
  onSearch: (value: string) => void
  onOpenRecord: (page: SearchPage, id: string) => void
  search: string
  profileName: string
  profileSubtitle: string
  profilePhotoDataUrl: string | null
  onSettingsClick: () => void
  onLogout: () => void
}

function TopBar({
  onMenuClick,
  onSearch,
  onOpenRecord,
  search,
  profileName,
  profileSubtitle,
  profilePhotoDataUrl,
  onSettingsClick,
  onLogout,
}: TopBarProps) {
  const [profileOpen, setProfileOpen] = useState(false)
  const profileRef = useRef<HTMLDivElement>(null)
  const initials = profileName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')

  useEffect(() => {
    const handleOutsideClick = (event: PointerEvent) => {
      if (!profileRef.current?.contains(event.target as Node)) {
        setProfileOpen(false)
      }
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setProfileOpen(false)
    }
    window.addEventListener('pointerdown', handleOutsideClick)
    window.addEventListener('keydown', handleEscape)
    return () => {
      window.removeEventListener('pointerdown', handleOutsideClick)
      window.removeEventListener('keydown', handleEscape)
    }
  }, [])

  return (
    <header className="topbar">
      <button
        aria-label="Open navigation menu"
        className="menu-button"
        onClick={onMenuClick}
        type="button"
      >
        <Icon name="menu" size={21} />
      </button>

      <GlobalSearch
        onOpenRecord={onOpenRecord}
        onSearch={onSearch}
        search={search}
      />

      <div className="topbar-actions">
        <SessionTimer />
        <ThemeToggle />
        <NotificationCenter onOpenRecord={onOpenRecord} />
        <span aria-hidden="true" className="topbar-divider" />
        <div className="profile-menu" ref={profileRef}>
          <button
            aria-expanded={profileOpen}
            aria-haspopup="menu"
            aria-label={`User profile: ${profileName}`}
            className="profile-button"
            onClick={() => setProfileOpen((open) => !open)}
            type="button"
          >
            <span className="profile-avatar">
              {profilePhotoDataUrl ? (
                <img alt="" src={profilePhotoDataUrl} />
              ) : (
                initials
              )}
            </span>
            <span className="profile-copy">
              <strong>{profileName}</strong>
              <small>{profileSubtitle}</small>
            </span>
            <Icon name="chevron" size={16} />
          </button>
          {profileOpen && (
            <div className="profile-menu-popover" role="menu">
              <div className="profile-menu-heading">
                <strong>{profileName}</strong>
                <span>{profileSubtitle}</span>
              </div>
              <SessionTimer compact />
              <button
                onClick={() => {
                  setProfileOpen(false)
                  onSettingsClick()
                }}
                role="menuitem"
                type="button"
              >
                Account settings
              </button>
              <button
                className="profile-menu-danger"
                onClick={() => {
                  setProfileOpen(false)
                  onLogout()
                }}
                role="menuitem"
                type="button"
              >
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

export default TopBar
