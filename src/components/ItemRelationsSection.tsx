import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  addItemRelation,
  deleteItemRelation,
  listItemRelations,
  listItemsForProject,
  updateItemRelationMode,
} from '../db/queries'
import type { Item, ItemRelation, ItemRelationMode } from '../db/types'
import {
  IconBlocks,
  IconChevronDown,
  IconDependsOn,
  IconPlus,
  IconRelated,
  IconTrash,
} from './KindIcons'
import { StatusMark } from './StatusMark'
import { tr } from '../lib/i18n/tr'

type Props = {
  item: Item
  /** Bump after external refreshes. */
  tick?: number
  onChanged?: () => void
  onFlash?: (message: string) => void
  onOpenItem: (id: string) => void
  /** Create a new item in the same project/Tema, already related to this one. */
  onCreateRelated: () => void
}

const MODE_LABEL: Record<ItemRelationMode, string> = {
  related: 'Related to',
  depends_on: 'Depends on',
  blocks: 'Blocks',
}

const MODES: ItemRelationMode[] = ['related', 'depends_on', 'blocks']

/** Carried by a dragged row, so that no other drop target takes it. */
const DRAG_TYPE = 'application/x-twice-relation'

const MODE_ICON = {
  related: IconRelated,
  depends_on: IconDependsOn,
  blocks: IconBlocks,
}

function ModeIcon({ mode }: { mode: ItemRelationMode }) {
  const Icon = MODE_ICON[mode]
  return <Icon className="kind-icon" />
}

type ModeMenuProps = {
  mode: ItemRelationMode
  /** Title of the related Item, for screen readers. */
  other: string
  onPick: (mode: ItemRelationMode) => void
}

/** The mode as an icon; a click lists the three, so the row moves only once. */
function ModeMenu({ mode, other, onPick }: ModeMenuProps) {
  const button = useRef<HTMLButtonElement>(null)
  const [at, setAt] = useState<{ top: number; right: number } | null>(null)
  const label = tr('Relation with {0}', other)

  useEffect(() => {
    if (!at) return
    const close = () => setAt(null)
    window.addEventListener('resize', close)
    window.addEventListener('wheel', close)
    return () => {
      window.removeEventListener('resize', close)
      window.removeEventListener('wheel', close)
    }
  }, [at])

  const toggle = () => {
    const box = button.current?.getBoundingClientRect()
    setAt(
      at || !box
        ? null
        : { top: box.bottom + 4, right: window.innerWidth - box.right },
    )
  }

  const close = () => {
    setAt(null)
    button.current?.focus()
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className="ghost icon-action relation-mode"
        title={tr(MODE_LABEL[mode])}
        aria-label={`${label}: ${tr(MODE_LABEL[mode])}`}
        aria-haspopup="menu"
        aria-expanded={at != null}
        onClick={toggle}
      >
        <ModeIcon mode={mode} />
        <IconChevronDown className="kind-icon relation-caret" />
      </button>
      {at
        ? createPortal(
            <>
              <div
                className="vault-menu-backdrop"
                role="presentation"
                onClick={close}
              />
              <div
                className="vault-menu relation-menu"
                role="menu"
                aria-label={label}
                style={at}
                onKeyDown={(e) => {
                  if (e.key !== 'Escape') return
                  e.stopPropagation()
                  close()
                }}
              >
                {MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="menuitemradio"
                    aria-checked={m === mode}
                    autoFocus={m === mode}
                    onClick={() => {
                      close()
                      if (m !== mode) onPick(m)
                    }}
                  >
                    <ModeIcon mode={m} />
                    <span className="vault-menu-name">{tr(MODE_LABEL[m])}</span>
                    <span aria-hidden>{m === mode ? '✓' : ''}</span>
                  </button>
                ))}
              </div>
            </>,
            document.body,
          )
        : null}
    </>
  )
}

/** Relations between items of the same project (symmetric or dependency). */
export function ItemRelationsSection({
  item,
  tick,
  onChanged,
  onFlash,
  onOpenItem,
  onCreateRelated,
}: Props) {
  const [rows, setRows] = useState<ItemRelation[]>([])
  const [picking, setPicking] = useState(false)
  const [query, setQuery] = useState('')
  const [pickMode, setPickMode] = useState<ItemRelationMode>('related')
  const [drag, setDrag] = useState<ItemRelation | null>(null)
  const [over, setOver] = useState<ItemRelationMode | null>(null)

  const reload = () => setRows(listItemRelations(item.id))

  useEffect(() => {
    reload()
    setPicking(false)
    setQuery('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, tick])

  const candidates = useMemo(() => {
    if (!picking) return []
    const taken = new Set(rows.map((r) => r.other.id))
    const q = query.trim().toLowerCase()
    return listItemsForProject(item.project_id)
      .filter((i) => i.id !== item.id && !taken.has(i.id))
      .filter((i) => !q || i.title.toLowerCase().includes(q))
      .slice(0, 12)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picking, query, rows, item.id, item.project_id])

  const bump = () => {
    reload()
    onChanged?.()
  }

  const attach = (otherId: string) => {
    try {
      addItemRelation(item.id, otherId, pickMode)
    } catch (err) {
      onFlash?.(err instanceof Error ? err.message : tr('Could not relate Items'))
      return
    }
    setPicking(false)
    setQuery('')
    bump()
  }

  const changeMode = (relationId: string, mode: ItemRelationMode) => {
    updateItemRelationMode(relationId, item.id, mode)
    bump()
  }

  const remove = (relationId: string) => {
    deleteItemRelation(relationId)
    bump()
  }

  const endDrag = () => {
    setDrag(null)
    setOver(null)
  }

  // The empty groups show up only while dragging, after the others: a row
  // never moves from under the cursor.
  const filled = MODES.filter((m) => rows.some((r) => r.mode === m))
  const groups = drag
    ? [...filled, ...MODES.filter((m) => !filled.includes(m))]
    : filled

  return (
    <section className={`entity-links-block item-relations relations-${localStorage.getItem('twice.relVariant') ?? 'rows'}`} aria-label={tr('Related to')}>
      <div className="section-head entity-links-head">
        <span className="item-relations-title">{tr('Related Items')}</span>
        <span className="item-relations-actions">
          <button
            type="button"
            className="add-action"
            onClick={() => setPicking((v) => !v)}
            aria-expanded={picking}
          >
            <IconPlus className="kind-icon" />{tr('Add related Item')}</button>
          <button
            type="button"
            className="add-action"
            onClick={onCreateRelated}
            title={tr('Create a new Item in this project, already related to this one')}
          >
            <IconPlus className="kind-icon" />{tr('Create related Item')}</button>
        </span>
      </div>

      {picking ? (
        <div className="item-relation-picker">
          <div className="item-relation-picker-bar">
            <select
              value={pickMode}
              aria-label={tr('Relation type')}
              onChange={(e) => setPickMode(e.target.value as ItemRelationMode)}
            >
              {MODES.map((m) => (
                <option key={m} value={m}>
                  {tr(MODE_LABEL[m])}
                </option>
              ))}
            </select>
            <input
              type="text"
              autoFocus
              value={query}
              placeholder={tr('Search Items in this project…')}
              aria-label={tr('Search Items')}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setPicking(false)
                if (e.key === 'Enter' && candidates[0]) attach(candidates[0].id)
              }}
            />
          </div>
          {candidates.length === 0 ? (
            <p className="empty-hint">{tr('No matching Items.')}</p>
          ) : (
            <ul className="item-relation-candidates">
              {candidates.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => attach(c.id)}>
                    <StatusMark
                      status={c.status}
                      toRelease={c.to_release}
                      stage={c.stage}
                    />
                    {c.title}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {rows.length === 0 ? (
        <p className="empty-hint entity-links-empty">{tr('No related Items yet.')}</p>
      ) : (
        groups.map((mode) => {
          const groupRows = rows.filter((r) => r.mode === mode)
          return (
            <div
              key={mode}
              className={
                'item-relation-group' +
                (groupRows.length === 0 ? ' drop-empty' : '') +
                (over === mode ? ' drop-over' : '')
              }
              onDragOver={(e) => {
                if (!drag || drag.mode === mode) return
                e.preventDefault()
                setOver(mode)
              }}
              onDragLeave={(e) => {
                if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
                setOver(null)
              }}
              onDrop={(e) => {
                if (!drag || drag.mode === mode) return
                e.preventDefault()
                // The row leaves its place: `dragend` may never come.
                endDrag()
                changeMode(drag.id, mode)
              }}
            >
              <h3 className="item-relation-group-title">{tr(MODE_LABEL[mode])}</h3>
              <ul className="entity-links-list">
                {groupRows.map((row) => (
                  <li
                    key={row.id}
                    className="entity-link-row"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(DRAG_TYPE, row.id)
                      e.dataTransfer.effectAllowed = 'move'
                      // Changing the page inside `dragstart` cancels the drag.
                      setTimeout(() => setDrag(row), 0)
                    }}
                    onDragEnd={endDrag}
                  >
                    <button
                      type="button"
                      className="linkish item-relation-open"
                      onClick={() => onOpenItem(row.other.id)}
                    >
                      <StatusMark
                        status={row.other.status}
                        toRelease={row.other.to_release}
                        stage={row.other.stage}
                      />
                      <span className="item-relation-name">{row.other.title}</span>
                    </button>
                    <ModeMenu
                      mode={row.mode}
                      other={row.other.title}
                      onPick={(mode) => changeMode(row.id, mode)}
                    />
                    <button
                      type="button"
                      className="ghost danger icon-action"
                      title={tr('Remove relation')}
                      aria-label={tr('Remove relation')}
                      onClick={() => remove(row.id)}
                    >
                      <IconTrash className="kind-icon" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        })
      )}
    </section>
  )
}
