import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import {
  addItemRelation,
  deleteItemRelation,
  listItemRelations,
  updateItemRelationMode,
} from '../../db/relations'
import type { Item, ItemRelation, ItemRelationMode } from '../../db/types'
import { errorDetail } from '../../lib/errors'
import { tr } from '../../lib/i18n/tr'
import { RELATION_MODES, relationLabel } from '../../lib/relationModes'
import { AddButton } from '../common/AddButton'
import { DeleteButton } from '../common/DeleteButton'
import { StatusMark } from '../common/StatusMark'
import { RelationModeMenu } from './RelationMode'
import { RelationPicker } from './RelationPicker'

/** Carried by a dragged row, so that no other drop target takes it. */
const DRAG_TYPE = 'application/x-twice-relation'

/** The Items of the same project this one relates to, depends on or blocks. */
export function ItemRelations({ item }: { item: Item }) {
  const { open, create, refresh, flash } = useApp()
  const relations = listItemRelations(item.id)
  const [picking, setPicking] = useState(false)
  const [newMode, setNewMode] = useState<ItemRelationMode>('related')
  const [dragged, setDragged] = useState<ItemRelation | null>(null)
  const [over, setOver] = useState<ItemRelationMode | null>(null)

  const add = (otherId: string) => {
    try {
      addItemRelation(item.id, otherId, newMode)
    } catch (err) {
      return flash(errorDetail(err))
    }
    setPicking(false)
    refresh()
  }
  const changeMode = (relation: ItemRelation, mode: ItemRelationMode) => {
    updateItemRelationMode(relation.id, item.id, mode)
    refresh()
  }
  const endDrag = () => {
    setDragged(null)
    setOver(null)
  }

  // The empty groups show up only while dragging, after the others: a row
  // never moves from under the cursor.
  const groups = RELATION_MODES.map((mode) => ({ mode, rows: relations.filter((r) => r.mode === mode) }))
  const filled = groups.filter((group) => group.rows.length > 0)
  const empty = groups.filter((group) => group.rows.length === 0)
  const shown = dragged ? [...filled, ...empty] : filled

  return (
    <section className="entity-links-block item-relations" aria-label={tr('Related to')}>
      <div className="section-head">
        <span className="item-relations-title">{tr('Related Items')}</span>
        <span className="item-relations-actions">
          <AddButton aria-expanded={picking} onClick={() => setPicking(!picking)}>
            {tr('Add related Item')}
          </AddButton>
          <AddButton
            title={tr('Create a new Item in this project, already related to this one')}
            onClick={() =>
              create({
                type: 'item',
                projectId: item.project_id,
                topicId: item.topic_id,
                relateToItemId: item.id,
              })
            }
          >
            {tr('Create related Item')}
          </AddButton>
        </span>
      </div>

      {picking ? (
        <RelationPicker
          item={item}
          taken={relations.map((r) => r.other.id)}
          mode={newMode}
          onMode={setNewMode}
          onPick={add}
          onClose={() => setPicking(false)}
        />
      ) : null}

      {relations.length === 0 ? (
        <p className="empty-hint entity-links-empty">{tr('No related Items yet.')}</p>
      ) : null}
      {shown.map(({ mode, rows }) => (
        <div
          key={mode}
          className={`item-relation-group${over === mode ? ' drop-over' : ''}`}
          onDragOver={(e) => {
            if (!dragged || dragged.mode === mode) return
            e.preventDefault()
            setOver(mode)
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null)
          }}
          onDrop={(e) => {
            if (!dragged || dragged.mode === mode) return
            e.preventDefault()
            // The row leaves its place: `dragend` may never come.
            endDrag()
            changeMode(dragged, mode)
          }}
        >
          <h3 className="item-relation-group-title">{relationLabel(mode)}</h3>
          <ul className="entity-links-list">
            {rows.map((relation) => (
              <li
                key={relation.id}
                className="entity-link-row"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(DRAG_TYPE, relation.id)
                  e.dataTransfer.effectAllowed = 'move'
                  // Changing the page inside `dragstart` cancels the drag.
                  setTimeout(() => setDragged(relation))
                }}
                onDragEnd={endDrag}
              >
                <button
                  type="button"
                  className="linkish item-relation-open"
                  onClick={() => open({ kind: 'item', id: relation.other.id })}
                >
                  <StatusMark
                    status={relation.other.status}
                    toRelease={relation.other.to_release}
                    stage={relation.other.stage}
                  />
                  <span className="one-line">{relation.other.title}</span>
                </button>
                <RelationModeMenu
                  mode={relation.mode}
                  other={relation.other.title}
                  onPick={(next) => changeMode(relation, next)}
                />
                <DeleteButton
                  title={tr('Remove relation')}
                  onClick={() => {
                    deleteItemRelation(relation.id)
                    refresh()
                  }}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}
