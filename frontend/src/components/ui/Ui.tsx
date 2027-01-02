import {
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TableHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  loading?: boolean
  variant?: 'primary' | 'secondary' | 'ghost'
}

export function UiButton({
  children,
  className = '',
  loading = false,
  variant = 'primary',
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      aria-busy={loading || undefined}
      className={`ui-button ui-button-${variant} ${className}`}
      data-loading={loading}
      disabled={loading || props.disabled}
    >
      {children}
    </button>
  )
}

export function UiInput({
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`ui-input ${className}`} />
}

export function UiSelect({
  className = '',
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`ui-select ${className}`} />
}

export function UiTextarea({
  className = '',
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`ui-textarea ${className}`} />
}

export function UiCard({
  children,
  className = '',
  interactive = false,
  ...props
}: HTMLAttributes<HTMLElement> & {
  children: ReactNode
  interactive?: boolean
}) {
  return (
    <section
      {...props}
      className={`ui-card${interactive ? ' ui-card-interactive' : ''} ${className}`}
    >
      {children}
    </section>
  )
}

export function UiBadge({
  children,
  className = '',
  tone = 'neutral',
}: {
  children: ReactNode
  className?: string
  tone?: 'neutral' | 'success' | 'warning' | 'danger'
}) {
  return (
    <span className={`ui-badge${tone === 'neutral' ? '' : ` ui-badge-${tone}`} ${className}`}>
      {children}
    </span>
  )
}

export function UiTable({
  children,
  className = '',
  ...props
}: TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="ui-table-scroll">
      <table {...props} className={`ui-table ${className}`}>
        {children}
      </table>
    </div>
  )
}

export function UiModal({
  ariaLabel,
  ariaLabelledBy,
  children,
  className = '',
  dismissible = true,
  onClose,
  size = 'md',
}: {
  ariaLabel?: string
  ariaLabelledBy?: string
  children: ReactNode
  className?: string
  dismissible?: boolean
  onClose: () => void
  size?: 'sm' | 'md' | 'lg'
}) {
  const dialogRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    dialogRef.current?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && dismissible) onClose()
      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        )
        if (focusable.length === 0) {
          event.preventDefault()
          dialogRef.current.focus()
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
  }, [dismissible, onClose])

  return (
    <div
      className="ui-modal-backdrop"
      onMouseDown={(event) => {
        if (dismissible && event.target === event.currentTarget) onClose()
      }}
    >
      <section
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-modal="true"
        className={`ui-modal${size === 'md' ? '' : ` ui-modal-${size}`} ${className}`}
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        {children}
      </section>
    </div>
  )
}

export function UiPageHeader({
  actions,
  description,
  eyebrow,
  title,
}: {
  actions?: ReactNode
  description?: ReactNode
  eyebrow?: ReactNode
  title: ReactNode
}) {
  return (
    <header className="ui-page-header">
      <div>
        {eyebrow && <p className="ui-page-header-eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="ui-page-header-actions">{actions}</div>}
    </header>
  )
}

export function UiSpinner({ label = 'Loading' }: { label?: string }) {
  return (
    <span aria-label={label} className="ui-spinner" role="status">
      <span className="sr-only">{label}</span>
    </span>
  )
}
