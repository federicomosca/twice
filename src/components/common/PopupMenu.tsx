import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type Props = {
  /** What the menu is about, for screen readers. */
  label: string
  /** Of the button, for screen readers, when what it shows is not enough. */
  buttonLabel?: string
  /** What the button shows. */
  button?: ReactNode
  buttonClass: string
  buttonStyle?: CSSProperties
  title?: string
  disabled?: boolean
  menuClass?: string
  /** Opens at the right of the button instead of under it. */
  atSide?: boolean
  /** The rows, one button each: a click on it also closes the menu. */
  children: ReactNode
}

/**
 * A button that opens a menu over the page. A click elsewhere, Esc, the wheel
 * or a new window size close it.
 */
export function PopupMenu({
  label,
  buttonLabel,
  button,
  buttonClass,
  buttonStyle,
  title,
  disabled,
  menuClass = '',
  atSide = false,
  children,
}: Props) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  /** Where the open menu is; null while it is closed. */
  const [place, setPlace] = useState<CSSProperties | null>(null)

  useEffect(() => {
    const menu = menuRef.current
    if (!place || !menu) return
    const first = menu.querySelector<HTMLElement>('[aria-checked="true"]') ?? menu.querySelector('button')
    first?.focus()
    const close = () => setPlace(null)
    window.addEventListener('resize', close)
    return () => window.removeEventListener('resize', close)
  }, [place])

  const open = () => {
    const box = buttonRef.current!.getBoundingClientRect()
    if (atSide) return setPlace({ top: box.top, left: box.right + 12 })
    // It hangs from the side of the button that has room.
    const top = box.bottom + 4
    setPlace(
      box.left < window.innerWidth / 2
        ? { top, left: box.left }
        : { top, right: window.innerWidth - box.right },
    )
  }
  const close = () => {
    setPlace(null)
    buttonRef.current?.focus()
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={buttonClass}
        style={buttonStyle}
        title={title}
        disabled={disabled}
        aria-label={buttonLabel}
        aria-haspopup="menu"
        aria-expanded={place !== null}
        onClick={place ? close : open}
      >
        {button}
      </button>
      {place
        ? // On the body: the sidebar and the rows would clip it.
          createPortal(
            <>
              <div className="popup-menu-backdrop" role="presentation" onClick={close} onWheel={close} />
              <div
                ref={menuRef}
                className={`popup-menu ${menuClass}`.trim()}
                role="menu"
                aria-label={label}
                style={place}
                onClick={(e) => {
                  if ((e.target as Element).closest('button')) close()
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Escape') return
                  e.stopPropagation()
                  close()
                }}
              >
                {children}
              </div>
            </>,
            document.body,
          )
        : null}
    </>
  )
}
