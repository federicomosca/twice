/** What opens over a note: the format of a selection, the typing menus, a web link. */
import type { Editor } from '@tiptap/core'
import { useEffect, useRef, type MouseEvent } from 'react'
import type { MenuRow, Point } from '../../lib/editor/menu'
import { tr } from '../../lib/i18n/tr'

/** Pressing a button of these must not take the selection away from the text. */
const keepFocus = (e: MouseEvent) => e.preventDefault()

export function FormatBubble({
  at,
  editor,
  onLink,
}: {
  at: Point
  editor: () => Editor | null
  onLink: (editor: Editor) => void
}) {
  const button = (label: string, title: string, run: (editor: Editor) => void) => (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={() => {
        const open = editor()
        if (open) run(open)
      }}
    >
      {label}
    </button>
  )
  return (
    <div className="notes-editor-pop notes-editor-bubble" style={at} onMouseDown={keepFocus}>
      {button('B', tr('Bold'), (e) => e.chain().focus().toggleBold().run())}
      {button('I', tr('Italic'), (e) => e.chain().focus().toggleItalic().run())}
      {button('S', tr('Strikethrough'), (e) => e.chain().focus().toggleStrike().run())}
      {button('</>', tr('Code'), (e) => e.chain().focus().toggleCode().run())}
      {button(tr('Link'), tr('Link'), onLink)}
    </div>
  )
}

/** The rows of the `/` or `[[` menu; the keys are handled by the editor. */
export function TypingMenu({
  at,
  rows,
  index,
  onRun,
}: {
  at: Point
  rows: MenuRow[]
  index: number
  onRun: (row: MenuRow) => void
}) {
  const list = useRef<HTMLUListElement>(null)
  // The arrows can move past what the menu shows: scroll with them.
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [index, rows.length])

  return (
    <ul
      ref={list}
      className="notes-editor-pop notes-editor-slash"
      style={{ top: at.top, left: at.left }}
      role="listbox"
      onMouseDown={keepFocus}
    >
      {rows.map((row, i) => (
        <li key={row.id} role="option" aria-selected={i === index}>
          <button type="button" onClick={() => onRun(row)}>
            {row.label}
            {row.detail ? <span className="notes-editor-detail">{row.detail}</span> : null}
          </button>
        </li>
      ))}
      {rows.length === 0 ? <li className="muted">{tr('No matches')}</li> : null}
    </ul>
  )
}

export function LinkForm({
  at,
  url,
  onChange,
  onApply,
  onClose,
}: {
  at: Point
  url: string
  onChange: (url: string) => void
  onApply: () => void
  onClose: (backToText: boolean) => void
}) {
  return (
    <div className="notes-editor-pop notes-editor-link" style={{ top: at.top, left: at.left }}>
      <input
        autoFocus
        type="text"
        value={url}
        placeholder="https://…"
        aria-label={tr('Link address')}
        onChange={(e) => onChange(e.target.value)}
        onBlur={(e) => {
          if (!e.currentTarget.parentElement?.contains(e.relatedTarget)) onClose(false)
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== 'Escape') return
          e.preventDefault()
          e.stopPropagation()
          if (e.key === 'Enter') onApply()
          else onClose(true)
        }}
      />
      <button type="button" onMouseDown={keepFocus} onClick={onApply}>
        {tr('Apply')}
      </button>
    </div>
  )
}
