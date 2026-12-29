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
  confirmLabel = tr('Delete'),
  danger = true,
  onConfirm,
  onCancel,
  ...rest
}: Props) {
  return (
    <Dialog
      alert
      {...rest}
      confirmLabel={confirmLabel}
      danger={danger}
      onSubmit={onConfirm}
      onClose={onCancel}
    />
  )
}
