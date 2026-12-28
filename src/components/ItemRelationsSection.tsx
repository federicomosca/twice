import { useEffect, useMemo, useState } from 'react'
import {
  addItemRelation,
  deleteItemRelation,
  listItemRelations,
  listItemsForProject,
  updateItemRelationMode,
} from '../db/queries'
import type { Item, ItemRelation, ItemRelationMode } from '../db/types'
import { IconClose, IconPlus } from './KindIcons'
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

  const groups: { mode: ItemRelationMode; title: string }[] = [
    { mode: 'depends_on', title: tr('Depends on') },
    { mode: 'related', title: tr('Related') },
    { mode: 'blocks', title: tr('Blocks') },
  ]
  const variant = localStorage.getItem('twice.relVariant') ?? 'rows'

  return (
    <section
      className={`props item-relations relations-${variant}`}
      aria-label={tr('Relations')}
    >
      <div className="props-head">
        <span>{tr('Relations')}</span>
        <button
          type="button"
          className="add-action"
          onClick={() => setPicking((v) => !v)}
          aria-expanded={picking}
          title={tr('Add related Item')}
        >
          <IconPlus className="kind-icon" />{tr('Add')}</button>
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
          <button
            type="button"
            className="add-action item-relation-create"
            onClick={onCreateRelated}
            title={tr('Create a new Item in this project, already related to this one')}
          >
            <IconPlus className="kind-icon" />{tr('Create related Item')}</button>
        </div>
      ) : null}

      {rows.length === 0 ? (
        picking ? null : (
          <p className="empty-hint item-relations-empty">{tr('No related Items yet.')}</p>
        )
      ) : (
        <div className="item-relation-groups">
          {groups.map((group) => {
            const groupRows = rows.filter((r) => r.mode === group.mode)
            if (groupRows.length === 0 && variant !== 'columns') return null
            return (
              <div key={group.mode} className="prop-row item-relation-group">
                <h3 className="prop-key">{group.title}</h3>
                <ul className="item-relation-list">
                  {groupRows.map((row) => (
                    <li key={row.id} className="item-relation-row">
                      <button
                        type="button"
                        className="item-relation-open"
                        title={row.other.title}
                        onClick={() => onOpenItem(row.other.id)}
                      >
                        <StatusMark
                          status={row.other.status}
                          toRelease={row.other.to_release}
                          stage={row.other.stage}
                        />
                        <span className="item-relation-name">{row.other.title}</span>
                      </button>
                      <span className="item-relation-tools">
                        <select
                          value={row.mode}
                          aria-label={tr('Relation with {0}', row.other.title)}
                          onChange={(e) =>
                            changeMode(row.id, e.target.value as ItemRelationMode)
                          }
                        >
                          {MODES.map((m) => (
                            <option key={m} value={m}>
                              {tr(MODE_LABEL[m])}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="ghost icon-action"
                          title={tr('Remove relation')}
                          aria-label={tr('Remove relation')}
                          onClick={() => remove(row.id)}
                        >
                          <IconClose className="kind-icon" />
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
