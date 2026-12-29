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
  /** Esc and a click outside. Leave it out while the dialog must stay open. */
  onClose?: () => void
  /** False when a click outside would lose what was typed: only Esc closes. */
  closeOnClickOutside?: boolean
  /** Fills the window, before a vault is open: there is no page behind. */
  gate?: boolean
  /** The submit button of `actions`, or Enter in a field. */
  onSubmit?: () => void
  /** The buttons at the bottom. */
  actions: ReactNode
  children?: ReactNode
}

/** The base of every dialog. The field to fill in first takes `autoFocus`. */
export function Dialog({
  title,
  message,
  className,
  alert = false,
  onClose,
  closeOnClickOutside = true,
  gate = false,
  onSubmit,
  actions,
  children,
}: Props) {
  const id = useId()

  useEffect(() => {
    if (!onClose) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const dialog = (
    <div
      className={gate ? 'unlock-boot' : 'modal-backdrop'}
      role="presentation"
      onClick={closeOnClickOutside ? onClose : undefined}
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
          onSubmit?.()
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
        <div className="modal-actions">{actions}</div>
      </form>
    </div>
  )
  // On the body, so that no style of the place it is used in reaches it.
  return gate ? dialog : createPortal(dialog, document.body)
}
