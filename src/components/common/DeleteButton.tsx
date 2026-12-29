import type { MouseEventHandler } from 'react'
import { tr } from '../../lib/i18n/tr'
import { IconTrash } from './KindIcons'

type Props = {
  onClick: MouseEventHandler<HTMLButtonElement>
  title?: string
  /** For screen readers, when the title does not say what it deletes. */
  label?: string
  disabled?: boolean
  className?: string
}

/** The trash can beside whatever can be deleted. */
export function DeleteButton({ onClick, title = tr('Delete'), label = title, disabled, className = '' }: Props) {
  return (
    <button
      type="button"
      className={`ghost danger icon-action ${className}`.trim()}
      title={title}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      <IconTrash className="kind-icon" />
    </button>
  )
}
