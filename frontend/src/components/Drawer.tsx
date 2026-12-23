import { useEffect, useRef, type ReactNode } from 'react'

type DrawerProps = {
  children: ReactNode
  description?: ReactNode
  onClose: () => void
  title: ReactNode
}

function Drawer({ children, description, onClose, title }: DrawerProps) {
  const panelRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    panelRef.current?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'Tab' && panelRef.current) {
        const focusable = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        )
        if (focusable.length === 0) {
          event.preventDefault()
          panelRef.current.focus()
          return
        }
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      previouslyFocused?.focus()
    }
  }, [onClose])

  return (
    <div
      className="pel-drawer-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <aside
        aria-label={typeof title === 'string' ? title : undefined}
        aria-modal="true"
        className="pel-drawer"
        ref={panelRef}
        role="dialog"
        tabIndex={-1}
      >
        <header className="pel-drawer-header">
          <div>
            <p className="pel-drawer-eyebrow">WORKSPACE</p>
            <h2>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <button
            aria-label="Close drawer"
            className="pel-icon-button"
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </header>
        <div className="pel-drawer-content">{children}</div>
      </aside>
    </div>
  )
}

export default Drawer
