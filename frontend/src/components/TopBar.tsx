import Icon from './Icon'
import GlobalSearch from '../features/global-search/GlobalSearch'
import NotificationCenter from '../features/global-search/NotificationCenter'
import type { SearchPage } from '../features/global-search/globalSearchData'
import '../features/global-search/Module10.css'

type TopBarProps = {
  onMenuClick: () => void
  onSearch: (value: string) => void
  onOpenRecord: (page: SearchPage, id: string) => void
  search: string
  profileName: string
  profileSubtitle: string
  profilePhotoDataUrl: string | null
  onProfileClick: () => void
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
  onProfileClick,
  onLogout,
}: TopBarProps) {
  const initials = profileName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')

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
        <NotificationCenter onOpenRecord={onOpenRecord} />
        <span aria-hidden="true" className="topbar-divider" />
        <button aria-label={`User profile: ${profileName}`} className="profile-button" onClick={onProfileClick} type="button">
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
          <button
            aria-label="Sign out"
            className="topbar-signout"
            onClick={onLogout}
            type="button"
          >
            Sign out
          </button>
      </div>
    </header>
  )
}

export default TopBar
