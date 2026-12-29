import { useState } from 'react'
import { listItemsForProject } from '../../db/items'
import type { Item, ItemRelationMode } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { RELATION_MODES, relationLabel } from '../../lib/relationModes'
import { StatusMark } from '../common/StatusMark'

const MAX_ROWS = 12

type Props = {
  item: Item
  /** The Items already related. */
  taken: string[]
  mode: ItemRelationMode
  onMode: (mode: ItemRelationMode) => void
  onPick: (itemId: string) => void
  onClose: () => void
}

/** Search the Items of the same project, to relate one. */
export function RelationPicker({ item, taken, mode, onMode, onPick, onClose }: Props) {
  const [query, setQuery] = useState('')
  const wanted = query.trim().toLowerCase()
  const found = listItemsForProject(item.project_id)
    .filter((i) => i.id !== item.id && !taken.includes(i.id) && i.title.toLowerCase().includes(wanted))
    .slice(0, MAX_ROWS)

  return (
    <div className="item-relation-picker">
      <div className="item-relation-picker-bar">
        <select
          value={mode}
          aria-label={tr('Relation type')}
          onChange={(e) => onMode(e.target.value as ItemRelationMode)}
        >
          {RELATION_MODES.map((m) => (
            <option key={m} value={m}>
              {relationLabel(m)}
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
            if (e.key === 'Escape') onClose()
            if (e.key === 'Enter' && found[0]) onPick(found[0].id)
          }}
        />
      </div>
      {found.length === 0 ? (
        <p className="empty-hint">{tr('No matching Items.')}</p>
      ) : (
        <ul className="item-relation-candidates">
          {found.map((i) => (
            <li key={i.id}>
              <button type="button" onClick={() => onPick(i.id)}>
                <StatusMark status={i.status} toRelease={i.to_release} stage={i.stage} />
                {i.title}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
