
import Icon from './Icon'

export type NavItem = {
  label: string
  icon: React.ComponentProps<typeof Icon>['name']
}

type SidebarProps = {
  activePage: string
  isOpen: boolean
  companyName: string
  companyLogoDataUrl: string | null
  isCollapsed: boolean
  navigation: NavItem[]
  canManageSettings: boolean
  onClose: () => void
  onNavigate: (page: string) => void
  onToggleCollapse: () => void
}

function Sidebar({
  activePage,
  isOpen,
  companyName,
  companyLogoDataUrl,
  isCollapsed,
  navigation,
  canManageSettings,
  onClose,
  onNavigate,
  onToggleCollapse,
}: SidebarProps) {
  return (
    <aside
      aria-label="Main navigation"
      className={`sidebar${isOpen ? ' sidebar-open' : ''}${isCollapsed ? ' sidebar-collapsed' : ''}`}
    >
      <div className="brand">
        <div aria-hidden="true" className="brand-mark">
          {companyLogoDataUrl ? (
            <img alt="" className="brand-mark-image" src={companyLogoDataUrl} />
          ) : (
            <>
              <span>PE</span>
              <i />
            </>
          )}
        </div>
        <div className="brand-copy">
          <span className="brand-name">{companyName}</span>
          <span className="brand-subtitle">STUDENT MANAGEMENT</span>
        </div>
        <button
          aria-label="Close navigation menu"
          className="sidebar-close"
          onClick={onClose}
          type="button"
        >
          ×
        </button>
      </div>

      <div className="nav-section-label">WORKSPACE</div>
      <nav className="nav-list">
        {navigation.map((item) => (
          <button
            aria-current={activePage === item.label ? 'page' : undefined}
            className={`nav-item${activePage === item.label ? ' nav-item-active' : ''}`}
            key={item.label}
            onClick={() => onNavigate(item.label)}
            type="button"
          >
            <Icon name={item.icon} size={19} />
            <span>{item.label}</span>
            <span aria-hidden="true" className="nav-tooltip">{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-bottom">
        {canManageSettings && (
          <div className="support-card">
            <div className="support-orbit" aria-hidden="true">✦</div>
            <p>Workspace setup</p>
            <span>Manage dropdowns &amp; custom fields</span>
            <button onClick={() => onNavigate('Settings')} type="button">
              Open system settings <Icon name="arrow" size={14} />
            </button>
          </div>
        )}
        <button
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-pressed={isCollapsed}
          className="sidebar-collapse-button"
          onClick={onToggleCollapse}
          type="button"
        >
          <Icon name="chevron" size={16} />
          <span>{isCollapsed ? 'Expand' : 'Collapse'}</span>
        </button>
        <div className="sidebar-version">
          <span>Internal workspace</span>
        </div>
      </div>
    </aside>
  )
}

export default Sidebar
