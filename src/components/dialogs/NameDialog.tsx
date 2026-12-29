import { useEffect, useRef, type ReactNode } from 'react'
import { tr } from '../../lib/i18n/tr'
import { Dialog } from './Dialog'

type Props = {
  title: string
  /** Of the name field. */
  label: string
  placeholder?: string
  confirmLabel?: string
  value: string
  onChange: (value: string) => void
  canConfirm: boolean
  onConfirm: () => void
  onCancel: () => void
  /** Fields above the name. */
  before?: ReactNode
  /** Fields below it. */
  children?: ReactNode
}

/** Asks for a name, already selected and ready to be typed over. */
export function NameDialog({
  title,
  label,
  placeholder,
  confirmLabel = tr('Create'),
  value,
  onChange,
  canConfirm,
  onConfirm,
  onCancel,
  before,
  children,
}: Props) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])

  return (
    <Dialog
      title={title}
      onClose={onCancel}
      onSubmit={() => {
        if (canConfirm) onConfirm()
      }}
      actions={
        <>
          <button type="button" className="ghost" onClick={onCancel}>{tr('Cancel')}</button>
          <button type="submit" disabled={!canConfirm}>
            {confirmLabel}
          </button>
        </>
      }
    >
      {before}
      <label>
        <span>{label}</span>
        <input
          ref={input}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      {children}
    </Dialog>
  )
}
