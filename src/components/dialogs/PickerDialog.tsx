import { useState, type ReactNode } from 'react'
import { tr } from '../../lib/i18n/tr'
import { Dialog } from './Dialog'

const MAX_ROWS = 40

export type PickerRow = { key: string; icon: ReactNode; title: string; context: string }

type Props<Row extends PickerRow> = {
  title: string
  subtitle?: string
  placeholder: string
  /** Shown when no row matches. */
  empty: string
  hint?: string
  rows: Row[]
  onPick: (row: Row) => void
  onCancel: () => void
}

/** Search a list by title or context, and pick a row with the mouse or the arrows. */
export function PickerDialog<Row extends PickerRow>({
  title,
  subtitle,
  placeholder,
  empty,
  hint,
  rows,
  onPick,
  onCancel,
}: Props<Row>) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const wanted = query.trim().toLocaleLowerCase()
  const shown = rows
    .filter((row) =>
      [row.title, row.context].some((text) => text.toLocaleLowerCase().includes(wanted)),
    )
    .slice(0, MAX_ROWS)

  return (
    <Dialog
      title={title}
      className="item-picker"
      onClose={onCancel}
      onSubmit={() => {
        if (shown[index]) onPick(shown[index])
      }}
      actions={
        <button type="button" className="ghost" onClick={onCancel}>
          {tr('Cancel')}
        </button>
      }
    >
      {subtitle ? <p className="muted small">{subtitle}</p> : null}
      <input
        type="text"
        autoFocus
        className="item-picker-search"
        value={query}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => {
          setQuery(e.target.value)
          setIndex(0)
        }}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
          e.preventDefault()
          const next = index + (e.key === 'ArrowDown' ? 1 : -1)
          setIndex(Math.max(0, Math.min(shown.length - 1, next)))
        }}
      />
      {shown.length === 0 ? (
        <p className="empty-hint">{empty}</p>
      ) : (
        <ul className="item-picker-list">
          {shown.map((row, i) => (
            <li key={row.key}>
              <button
                type="button"
                className={i === index ? 'active' : undefined}
                onClick={() => onPick(row)}
              >
                {row.icon}
                <span className="item-picker-text">
                  <span className="item-picker-title">{row.title}</span>
                  <span className="muted small">{row.context}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {hint ? <p className="muted small">{hint}</p> : null}
    </Dialog>
  )
}
