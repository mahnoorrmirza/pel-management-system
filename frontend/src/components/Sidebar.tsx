import Icon from './Icon'

const navigation = [
  { label: 'Dashboard', icon: 'dashboard' },
  { label: 'Students', icon: 'students' },
  { label: 'Leads & Enquiries', icon: 'leads' },
  { label: 'Applications', icon: 'applications' },
  { label: 'Documents', icon: 'documents' },
  { label: 'Tasks & Follow-ups', icon: 'tasks' },
  { label: 'Employees', icon: 'employees' },
  { label: 'Reports', icon: 'reports' },
  { label: 'Settings', icon: 'settings' },
] as const

type SidebarProps = {
  activePage: string
  isOpen: boolean
  companyName: string
  companyLogoDataUrl: string | null
  taskReminderCount?: number
  onClose: () => void
  onNavigate: (page: string) => void
}

function Sidebar({
  activePage,
  isOpen,
  companyName,
  companyLogoDataUrl,
  taskReminderCount = 0,
  onClose,
  onNavigate,
}: SidebarProps) {
  return (
    <aside aria-label="Main navigation" className={`sidebar${isOpen ? ' sidebar-open' : ''}`}>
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
            {item.label === 'Tasks & Follow-ups' && taskReminderCount > 0 && (
              <span
                aria-label={`${taskReminderCount} task reminders`}
                className="nav-count"
              >
                {taskReminderCount}
              </span>
            )}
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
