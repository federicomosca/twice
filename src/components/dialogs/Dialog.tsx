import { useEffect, useId, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { tr } from '../../lib/i18n/tr'

type Props = {
  title: string
  /** The text under the title. */
  message?: string
  /** Added to `.modal`. */
  className?: string
  /** A question that stops the work: screen readers announce it at once. */
  alert?: boolean
  /** Fills the window, before a vault is open: there is no page behind. */
  gate?: boolean

  /** Cancel, Esc and a click outside. Left out when there is no way back. */
  onClose?: () => void
  cancelLabel?: string
  /** False when a click outside would lose what was typed: only Esc closes. */
  closeOnClickOutside?: boolean

  /** The confirm button, or Enter in a field. */
  onSubmit?: () => void
  /** Without it the only button is Cancel. */
  confirmLabel?: string
  canConfirm?: boolean
  /** The confirm button deletes something. */
  danger?: boolean
  /** While it works: the dialog stays open and its buttons wait. */
  busy?: boolean

  /** Other buttons, in place of Cancel and confirm. */
  actions?: ReactNode
  children?: ReactNode
}

/** The base of every dialog. The field to fill in first takes `autoFocus`. */
export function Dialog({
  title,
  message,
  className,
  alert = false,
  gate = false,
  onClose,
  cancelLabel = tr('Cancel'),
  closeOnClickOutside = true,
  onSubmit,
  confirmLabel,
  canConfirm = true,
  danger = false,
  busy = false,
  actions,
  children,
}: Props) {
  const id = useId()
  const close = busy ? undefined : onClose

  useEffect(() => {
    if (!close) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])

  const dialog = (
    <div
      className={gate ? 'unlock-boot' : 'modal-backdrop'}
      role="presentation"
      onClick={closeOnClickOutside ? close : undefined}
    >
      <form
        className={className ? `modal ${className}` : 'modal'}
        role={alert ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={message ? `${id}-message` : undefined}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          if (canConfirm && !busy) onSubmit?.()
        }}
      >
        {gate ? <div className="boot-brand">{tr('TWICE')}</div> : null}
        <h2 id={`${id}-title`}>{title}</h2>
        {message ? (
          <p id={`${id}-message`} className="confirm-message">
            {message}
          </p>
        ) : null}
        {children}
        <div className="modal-actions">
          {actions ?? (
            <>
              {onClose ? (
                <button type="button" className="ghost" disabled={busy} onClick={onClose}>
                  {cancelLabel}
                </button>
              ) : null}
              {confirmLabel ? (
                <button
                  type="submit"
                  // A question with nothing to fill in: Enter confirms.
                  autoFocus={alert && !children}
                  className={danger ? 'danger' : undefined}
                  disabled={!canConfirm || busy}
                >
                  {confirmLabel}
                </button>
              ) : null}
            </>
          )}
        </div>
      </form>
    </div>
  )
  // On the body, so that no style of the place it is used in reaches it.
  return gate ? dialog : createPortal(dialog, document.body)
}
