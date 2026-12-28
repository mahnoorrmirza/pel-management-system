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
  | 'trash'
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

// Icon strokes transferred from reference/prototype-2.0/ui.tsx (strokeWidth 1.7)
const iconPaths: Record<IconName, ReactNode> = {
  dashboard: (
    <path d="M4 13h6V4H4zM14 20h6V11h-6zM14 4h6v4h-6zM4 20h6v-4H4z" />
  ),
  students: (
    <path d="M16 20v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 20v-2a4 4 0 0 0-3-3.9" />
  ),
  leads: <path d="M4 5h16v11H8l-4 4z" />,
  enquiries: <path d="M4 5h16v11H8l-4 4z" />,
  applications: <path d="M6 3h9l4 4v14H6zM14 3v5h5" />,
  documents: (
    <>
      <path d="M7 3h7l5 5v13H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Z" />
      <path d="M14 3v6h5M8 13h7M8 17h7" />
    </>
  ),
  tasks: (
    <path d="M9 11l3 3 8-8M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h11" />
  ),
  employees: <path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z" />,
  reports: (
    <>
      <path d="M4 20V4M4 20h17" />
      <path d="m7 15 4-4 3 2 6-7M16 6h4v4" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16M10 11v6M14 11v6" />
      <path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" />
    </>
  ),
  settings: <path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6" />,
  search: (
    <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5" />
  ),
  bell: <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  chevron: <path d="m7 10 5 5 5-5" />,
  arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
  moon: <path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z" />,
  sun: (
    <path d="M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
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

function Icon({ name, size = 18 }: IconProps) {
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
