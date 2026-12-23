
import Icon from './Icon'

type EmployeeRole = 'Admin' | 'Manager' | 'Employee'

const navigationByRole: Record<
  EmployeeRole,
  { label: string; icon: React.ComponentProps<typeof Icon>['name'] }[]
> = {
  Admin: [
    { label: 'Dashboard', icon: 'dashboard' },
    { label: 'Students', icon: 'students' },
    { label: 'Leads & Enquiries', icon: 'leads' },
    { label: 'Applications', icon: 'applications' },
    { label: 'Documents', icon: 'documents' },
    { label: 'Tasks & Follow-ups', icon: 'tasks' },
    { label: 'Employees', icon: 'employees' },
    { label: 'Reports', icon: 'reports' },
    { label: 'Settings', icon: 'settings' },
  ],
  Manager: [
    { label: 'Dashboard', icon: 'dashboard' },
    { label: 'Students', icon: 'students' },
    { label: 'Leads & Enquiries', icon: 'leads' },
    { label: 'Applications', icon: 'applications' },
    { label: 'Documents', icon: 'documents' },
    { label: 'Tasks & Follow-ups', icon: 'tasks' },
    { label: 'Employees', icon: 'employees' },
    { label: 'Reports', icon: 'reports' },
  ],
  Employee: [
    { label: 'Dashboard', icon: 'dashboard' },
    { label: 'Students', icon: 'students' },
    { label: 'Leads & Enquiries', icon: 'leads' },
    { label: 'Applications', icon: 'applications' },
    { label: 'Documents', icon: 'documents' },
    { label: 'Tasks & Follow-ups', icon: 'tasks' },
  ],
}

type SidebarProps = {
  activePage: string
  isOpen: boolean
  companyName: string
  companyLogoDataUrl: string | null
  isCollapsed: boolean
  currentRole: EmployeeRole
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
  currentRole,
  onClose,
  onNavigate,
  onToggleCollapse,
}: SidebarProps) {
  const navigation = navigationByRole[currentRole]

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
        <div className="support-card">
          <div className="support-orbit" aria-hidden="true">✦</div>
          <p>Need a hand?</p>
          <span>Visit the team knowledge hub</span>
          <button onClick={() => onNavigate('Settings')} type="button">
            Open system settings <Icon name="arrow" size={14} />
          </button>
        </div>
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
          <span className="online-indicator" />
          <span>Internal workspace</span>
          <span className="version-number">v1.0</span>
        </div>
      </div>
    </aside>
  )
}

export default Sidebar
