import { useEffect, type ReactNode } from 'react'

export type ToastTone = 'success' | 'error' | 'info'

export type ToastMessage = {
  id: number
  message: ReactNode
  tone: ToastTone
}

type ToastStackProps = {
  onDismiss: (id: number) => void
  toasts: ToastMessage[]
}

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: ToastMessage
  onDismiss: (id: number) => void
}) {
  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(toast.id), 4500)
    return () => window.clearTimeout(timer)
  }, [onDismiss, toast.id])

  return (
    <div
      className={`pel-toast pel-toast-${toast.tone}`}
      role={toast.tone === 'error' ? 'alert' : 'status'}
    >
      <span aria-hidden="true" className="pel-toast-indicator" />
      <span>{toast.message}</span>
      <button
        aria-label="Dismiss notification"
        onClick={() => onDismiss(toast.id)}
        type="button"
      >
        ×
      </button>
    </div>
  )
}

function ToastStack({ onDismiss, toasts }: ToastStackProps) {
  return (
    <div aria-live="polite" className="pel-toast-stack">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} onDismiss={onDismiss} toast={toast} />
      ))}
    </div>
  )
}

export default ToastStack
