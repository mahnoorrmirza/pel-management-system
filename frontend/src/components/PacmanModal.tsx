import { useEffect } from 'react'
import { UiModal } from './ui/Ui'

type PacmanModalProps = {
  open: boolean
  onClose: () => void
}

/**
 * Clean overlay integration point for the forthcoming Pac-Man mini-game.
 * Supplied game code/assets can be mounted inside #pel-pacman-mount without
 * affecting CRM navigation or workflow state.
 */
export function PacmanModal({ open, onClose }: PacmanModalProps) {
  useEffect(() => {
    if (!open) return
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <UiModal
      ariaLabelledBy="pel-pacman-title"
      onClose={onClose}
      size="md"
    >
      <div className="pel-modal-header">
        <div>
          <p className="pel-panel-eyebrow">BREAK TIME</p>
          <h2 id="pel-pacman-title">Pac-Man</h2>
          <p>Overlay ready for the supplied game module and assets.</p>
        </div>
        <button
          aria-label="Close Pac-Man overlay"
          className="pel-icon-button"
          onClick={onClose}
          type="button"
        >
          ×
        </button>
      </div>
      <div
        id="pel-pacman-mount"
        data-pacman-integration="ready"
        style={{
          minHeight: 240,
          display: 'grid',
          placeItems: 'center',
          border: '1px dashed var(--border)',
          borderRadius: 12,
          padding: 24,
          textAlign: 'center',
          color: 'var(--muted)',
          background: 'var(--surface2)',
        }}
      >
        <div>
          <strong style={{ display: 'block', color: 'var(--text)', marginBottom: 6 }}>
            Game module not installed yet
          </strong>
          <span style={{ fontSize: 13 }}>
            Mount the provided Pac-Man game component inside this container.
          </span>
        </div>
      </div>
    </UiModal>
  )
}
