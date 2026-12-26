import type { ComponentProps } from 'react'
import Icon from './Icon'

export type NavItem = {
  label: string
  icon: ComponentProps<typeof Icon>['name']
}

type SidebarProps = {
  activePage: string
  isOpen: boolean
  companyName: string
  companyLogoDataUrl: string | null
  isCollapsed: boolean
  navigation: NavItem[]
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
            <span>P</span>
          )}
        </div>
        <div className="brand-copy">
          <b className="brand-name">{companyName}</b>
          <small className="brand-subtitle">Management System</small>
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

      <nav aria-label="Workspace modules" className="nav-list">
        {navigation.map((item) => (
          <button
            aria-current={activePage === item.label ? 'page' : undefined}
            className={`nav-item${activePage === item.label ? ' nav-item-active' : ''}`}
            key={item.label}
            onClick={() => onNavigate(item.label)}
            type="button"
          >
            <Icon name={item.icon} size={18} />
            <span>{item.label}</span>
            <span aria-hidden="true" className="nav-tooltip">{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-bottom">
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
