import type { ReactNode } from 'react'
import { tr } from '../../lib/i18n/tr'
import { Dialog } from './Dialog'

type Props = {
  title: string
  message?: string
  confirmLabel?: string
  /** Confirm stays disabled until the prompt has a usable value. */
  canConfirm: boolean
  onConfirm: () => void
  onCancel: () => void
  /** The input(s) to fill in. */
  children: ReactNode
}

/** Asks for a value before doing something. */
export function PromptDialog({
  title,
  message,
  confirmLabel = tr('Confirm'),
  canConfirm,
  onConfirm,
  onCancel,
  children,
}: Props) {
  return (
    <Dialog
      title={title}
      message={message}
      onClose={onCancel}
      onSubmit={onConfirm}
      actions={
        <>
          <button type="button" className="ghost" onClick={onCancel}>
            {tr('Cancel')}
          </button>
          <button type="submit" disabled={!canConfirm}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="prompt-dialog-body">{children}</div>
    </Dialog>
  )
}
