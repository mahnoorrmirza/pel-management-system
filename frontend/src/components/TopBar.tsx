import { useEffect, useRef, useState } from 'react'
import Icon from './Icon'
import GlobalSearch from '../features/global-search/GlobalSearch'
import NotificationCenter from '../features/global-search/NotificationCenter'
import { ThemeToggle } from './ThemeToggle'
import { PacmanModal } from './PacmanModal'
import { UiButton } from './ui/Ui'
import type { SearchPage } from '../features/global-search/types'
import '../features/global-search/Module10.css'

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
  const [pacmanOpen, setPacmanOpen] = useState(false)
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
        <ThemeToggle />
        <UiButton
          aria-label="Open Pac-Man overlay"
          className="ui-button-icon"
          onClick={() => setPacmanOpen(true)}
          title="Pac-Man"
          type="button"
          variant="ghost"
        >
          <Icon name="pacman" size={19} />
        </UiButton>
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
      <PacmanModal onClose={() => setPacmanOpen(false)} open={pacmanOpen} />
    </header>
  )
}

export default TopBar
