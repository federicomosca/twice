import { tr } from '../../lib/i18n/tr'
import { Dialog } from './Dialog'

type Props = {
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Asks before doing something; by default a deletion. */
export function ConfirmDialog({
  title,
  message,
  confirmLabel = tr('Delete'),
  cancelLabel = tr('Cancel'),
  danger = true,
  onConfirm,
  onCancel,
}: Props) {
  return (
    <Dialog
      alert
      title={title}
      message={message}
      onClose={onCancel}
      onSubmit={onConfirm}
      actions={
        <>
          <button type="button" className="ghost" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button type="submit" autoFocus className={danger ? 'danger' : undefined}>
            {confirmLabel}
          </button>
        </>
      }
    />
  )
}
