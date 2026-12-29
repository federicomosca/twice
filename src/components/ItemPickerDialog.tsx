import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { listTree, listUnassignedTreeProjects } from '../db/projects'
import type { Item, TreeProject } from '../db/types'
import { StatusMark } from './StatusMark'
import { tr } from '../lib/i18n/tr'

type Props = {
  title: string
  subtitle?: string
  confirmHint?: string
  onPick: (itemId: string) => void
  onCancel: () => void
}

type Row = { item: Item; context: string }

const STATUS_RANK: Record<string, number> = {
  in_progress: 0,
  todo: 1,
  suspended: 2,
  done: 3,
}

function collect(): Row[] {
  const rows: Row[] = []
  const visit = (project: TreeProject) => {
    for (const tema of project.temi) {
      for (const item of tema.items) {
        rows.push({ item, context: `${project.name} › ${tema.title}` })
      }
    }
    for (const item of project.looseItems) {
      rows.push({ item, context: `${project.name} › Quick Items` })
    }
  }
  for (const account of listTree()) {
    for (const project of account.projects) visit(project)
  }
  for (const project of listUnassignedTreeProjects()) visit(project)
  return rows.sort(
    (a, b) =>
      (STATUS_RANK[a.item.status] ?? 9) - (STATUS_RANK[b.item.status] ?? 9) ||
      a.item.title.localeCompare(b.item.title, undefined, { sensitivity: 'base' }),
  )
}

/** Search every item of the vault and pick one (e.g. to save a free timer on it). */
export function ItemPickerDialog({
  title,
  subtitle,
  confirmHint,
  onPick,
  onCancel,
}: Props) {
  const all = useMemo(collect, [])
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const q = query.trim().toLowerCase()
  const rows = useMemo(
    () =>
      all
        .filter(
          (r) =>
            !q ||
            r.item.title.toLowerCase().includes(q) ||
            r.context.toLowerCase().includes(q),
        )
        .slice(0, 40),
    [all, q],
  )
  const active = Math.min(index, Math.max(0, rows.length - 1))

  return createPortal(
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="modal item-picker"
        role="dialog"
        aria-modal="true"
        aria-labelledby="item-picker-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="item-picker-title">{title}</h2>
        {subtitle ? <p className="muted small">{subtitle}</p> : null}
        <input
          type="text"
          autoFocus
          className="item-picker-search"
          value={query}
          placeholder={tr('Search Items…')}
          aria-label={tr('Search Items')}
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
              onPick(rows[active]!.item.id)
            }
          }}
        />
        {rows.length === 0 ? (
          <p className="empty-hint">{tr('No matching Items.')}</p>
        ) : (
          <ul className="item-picker-list">
            {rows.map((r, i) => (
              <li key={r.item.id}>
                <button
                  type="button"
                  className={i === active ? 'active' : undefined}
                  onClick={() => onPick(r.item.id)}
                >
                  <StatusMark
                    status={r.item.status}
                    toRelease={r.item.to_release}
                    stage={r.item.stage}
                  />
                  <span className="item-picker-text">
                    <span className="item-picker-title">{r.item.title}</span>
                    <span className="muted small">{r.context}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {confirmHint ? <p className="muted small">{confirmHint}</p> : null}
        <div className="modal-actions">
          <button type="button" className="ghost" onClick={onCancel}>{tr('Cancel')}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
