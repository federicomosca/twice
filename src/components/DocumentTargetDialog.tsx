import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { listDocumentTargets } from '../db/documents'
import type { DocumentTarget } from '../db/types'
import { tr } from '../lib/i18n/tr'
import { IconItem, IconPenLine, IconProject, IconTema } from './KindIcons'

type Props = {
  title: string
  onPick: (target: DocumentTarget) => void
  onCancel: () => void
}

const ICONS = {
  project: IconProject,
  tema: IconTema,
  item: IconItem,
  note: IconPenLine,
}

/** Search projects, Topics, Items and notes, and pick one. */
export function DocumentTargetDialog({ title, onPick, onCancel }: Props) {
  const all = useMemo(listDocumentTargets, [])
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const q = query.trim().toLocaleLowerCase()
  const rows = all
    .filter((r) =>
      [r.title, r.context].some((text) => text.toLocaleLowerCase().includes(q)),
    )
    .slice(0, 40)
  const active = Math.min(index, Math.max(0, rows.length - 1))

  return createPortal(
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="modal item-picker"
        role="dialog"
        aria-modal="true"
        aria-labelledby="document-target-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="document-target-title">{title}</h2>
        <input
          type="text"
          autoFocus
          className="item-picker-search"
          value={query}
          placeholder={tr('Search projects, Topics, Items and notes…')}
          aria-label={tr('Search projects, Topics, Items and notes…')}
          onChange={(e) => {
            setQuery(e.target.value)
            setIndex(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onCancel()
            else if (e.key === 'ArrowDown') {
              e.preventDefault()
              setIndex(Math.min(rows.length - 1, active + 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setIndex(Math.max(0, active - 1))
            } else if (e.key === 'Enter' && rows[active]) {
              e.preventDefault()
              onPick(rows[active]!)
            }
          }}
        />
        {rows.length === 0 ? (
          <p className="empty-hint">{tr('Nothing matches.')}</p>
        ) : (
          <ul className="item-picker-list">
            {rows.map((r, i) => {
              const Icon = ICONS[r.kind]
              return (
                <li key={`${r.kind}:${r.id}`}>
                  <button
                    type="button"
                    className={i === active ? 'active' : undefined}
                    onClick={() => onPick(r)}
                  >
                    <Icon className="kind-icon" />
                    <span className="item-picker-text">
                      <span className="item-picker-title">{r.title}</span>
                      <span className="muted small">{r.context}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <div className="modal-actions">
          <button type="button" className="ghost" onClick={onCancel}>{tr('Cancel')}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
