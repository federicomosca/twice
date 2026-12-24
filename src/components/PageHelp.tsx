import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useBoolPref } from '../hooks/useBoolPref'
import { tr } from '../lib/i18n/tr'
import {
  isPageHelpSeen,
  markPageHelpSeen,
  PAGE_HELP,
  PAGE_HELP_CLOSED_EVENT,
  pageHelpPref,
  type PageHelpId,
  type PageHelpText,
} from '../lib/pageHelp'
import { shortcutLabel } from '../lib/shortcutPref'

/** `**words**` → bold. */
function withBold(text: string) {
  return text
    .split('**')
    .map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))
}

/** Gap kept between the panel and the edge of the window. */
const MARGIN = 12

/** “?” next to a page title. The dot stays until the help is first opened. */
export function PageHelp({ page }: { page: PageHelpId }) {
  const [enabled] = useBoolPref(pageHelpPref)
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState(() => isPageHelpSeen(page))
  const [shift, setShift] = useState(0)
  const rootRef = useRef<HTMLSpanElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLSpanElement>(null)
  const panelId = useId()
  const help: PageHelpText = PAGE_HELP[page]
  const keys = help.shortcut ? shortcutLabel(help.shortcut) : ''

  useLayoutEffect(() => {
    if (!open) return
    const root = rootRef.current
    const panel = panelRef.current
    if (!root || !panel) return
    const right = root.getBoundingClientRect().left + panel.offsetWidth
    setShift(Math.min(0, window.innerWidth - MARGIN - right))
  }, [open])

  // The cleanup runs however the panel goes away, unmounting included.
  useEffect(() => {
    if (!open) return
    return () => {
      window.dispatchEvent(new Event(PAGE_HELP_CLOSED_EVENT))
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
      buttonRef.current?.focus()
    }
    window.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  if (!enabled) return null

  return (
    <span className="page-help" ref={rootRef}>
      <button
        type="button"
        ref={buttonRef}
        className={`page-help-btn${seen ? '' : ' unseen'}`}
        title={tr('What is this page for?')}
        aria-label={tr('What is this page for?')}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          setOpen(!open)
          if (!seen) {
            markPageHelpSeen(page)
            setSeen(true)
          }
        }}
      >
        ?
      </button>
      {open ? (
        <span
          className="page-help-panel"
          id={panelId}
          ref={panelRef}
          role="note"
          style={{ left: shift }}
        >
          <strong className="page-help-question">{tr(help.question)}</strong>
          <span className="page-help-text">{tr(help.about)}</span>
          <span className="page-help-text">
            <b>{tr('To start:')}</b> {withBold(tr(help.start))}
          </span>
          {keys ? (
            <span className="page-help-keys">
              <span>
                {help.shortcut === 'newTopic'
                  ? tr('New Topic')
                  : help.shortcut === 'newItem'
                    ? tr('New Item')
                    : tr('Open this page')}
              </span>
              <kbd>{keys}</kbd>
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  )
}
