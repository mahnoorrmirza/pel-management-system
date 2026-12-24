import type { ReactNode } from 'react'

type IconName =
  | 'dashboard'
  | 'students'
  | 'leads'
  | 'enquiries'
  | 'applications'
  | 'documents'
  | 'tasks'
  | 'employees'
  | 'reports'
  | 'settings'
  | 'search'
  | 'bell'
  | 'menu'
  | 'chevron'
  | 'arrow'
  | 'moon'
  | 'sun'
  | 'visa'
  | 'pacman'

type IconProps = {
  name: IconName
  size?: number
}

const iconPaths: Record<IconName, ReactNode> = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  students: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 20a5.5 5.5 0 0 1 11 0M16 5.2a3 3 0 0 1 0 5.6M17 14.5a5 5 0 0 1 3.5 4.7" />
    </>
  ),
  leads: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4M11 8v6M8 11h6" />
    </>
  ),
  enquiries: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4M11 8v6M8 11h6" />
    </>
  ),
  applications: (
    <>
      <path d="M8 4h8l4 4v12H4V4h4ZM8 4v5h8V4M8 13h8M8 17h5" />
    </>
  ),
  documents: (
    <>
      <path d="M7 3h7l5 5v13H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Z" />
      <path d="M14 3v6h5M8 13h7M8 17h7" />
    </>
  ),
  tasks: (
    <>
      <rect x="4" y="4" width="16" height="17" rx="2" />
      <path d="M8 4.5h8M8 10h8M8 14h5M8 18h3" />
      <path d="m5 10 1 1 2-2" />
    </>
  ),
  employees: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20v-1a6 6 0 0 1 12 0v1H3ZM17 7h4M19 5v4M17 14a5 5 0 0 1 4 5v1" />
    </>
  ),
  reports: (
    <>
      <path d="M4 20V4M4 20h17" />
      <path d="m7 15 4-4 3 2 6-7M16 6h4v4" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.8 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.8-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.8-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.8 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z" />
    </>
  ),
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  bell: (
    <>
      <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" />
    </>
  ),
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  chevron: <path d="m7 10 5 5 5-5" />,
  arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
  moon: <path d="M20 15.2A8.5 8.5 0 0 1 8.8 4a8.5 8.5 0 1 0 11.2 11.2Z" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.66 6.34l1.41-1.41" />
    </>
  ),
  visa: (
    <>
      <path d="M3 8h18v11H3zM3 11h18M7 15h4" />
      <path d="m14 4 2 2 4-4" />
    </>
  ),
  pacman: (
    <>
      <path d="M19.8 7.5A9 9 0 1 0 19.8 16.5L12 12l7.8-4.5Z" />
      <circle cx="11.5" cy="7.5" r="1" fill="currentColor" stroke="none" />
    </>
  ),
}

function Icon({ name, size = 20 }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      viewBox="0 0 24 24"
      width={size}
    >
      {iconPaths[name]}
    </svg>
  )
}

export default Icon
