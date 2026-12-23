import { tr } from '../lib/i18n/tr'
import { useEffect, type ReactNode } from 'react'

type Props = {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  /** Confirm stays disabled until the prompt has a usable value. */
  canConfirm: boolean
  onConfirm: () => void
  onCancel: () => void
  /** The input(s) to fill in. */
  children: ReactNode
}

/** Modal prompt: asks for one value before an action goes through. */
export function PromptDialog({
  title,
  message,
  confirmLabel = tr('Confirm'),
  cancelLabel = tr('Cancel'),
  canConfirm,
  onConfirm,
  onCancel,
  children,
}: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  return (
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="prompt-dialog-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="prompt-dialog-title">{title}</h2>
        {message ? <p className="confirm-message">{message}</p> : null}
        <div className="prompt-dialog-body">{children}</div>
        <div className="modal-actions">
          <button type="button" className="ghost" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button type="button" disabled={!canConfirm} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
