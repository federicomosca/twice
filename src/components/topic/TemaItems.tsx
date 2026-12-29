import { useLayoutEffect, useRef, useState } from 'react'
import { useApp } from '../../app/AppContext'
import { useItemActions } from '../../app/useItemActions'
import type { Item, ItemStatus, Tema } from '../../db/types'
import { usePref } from '../../hooks/usePref'
import { itemListSortPref } from '../../lib/appPrefs'
import { acceptInProject, draggedItemId } from '../../lib/dnd'
import { tr } from '../../lib/i18n/tr'
import { moveInOrder, sortListedItems } from '../../lib/itemSort'
import { ITEM_STATUS_LIST_ORDER } from '../../lib/itemStatus'
import { optionLabel, type LabeledOption } from '../../lib/workspaceEntityConfig'
import { ItemButton } from '../common/ItemButton'
import { ItemListSortControls } from '../common/ItemListSortControls'
import { IconPlus } from '../common/KindIcons'

/** The list grows up to this many Items, then it scrolls. */
const ROWS_SHOWN = 6

type Props = {
  tema: Tema
  items: Item[]
  statuses: LabeledOption[]
}

/**
 * The Items of a Topic by status. Dragging one onto another group changes its
 * status, onto a row of its own group changes its place.
 */
export function TemaItems({ tema, items, statuses }: Props) {
  const { create } = useApp()
  const { change, reorder } = useItemActions()
  const [sort] = usePref(itemListSortPref)

  const [draggingId, setDraggingId] = useState<string | null>(null)
  /** What is under the dragged Item: a group, or a row by its id. */
  const [over, setOver] = useState<{ status: ItemStatus } | { row: string } | null>(null)
  const dragged = items.find((i) => i.id === draggingId)
  const endDrag = () => {
    setDraggingId(null)
    setOver(null)
  }

  const listRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    const fit = () => {
      const rows = list.querySelectorAll('button[draggable]')
      list.style.maxHeight =
        rows.length > ROWS_SHOWN
          ? `${rows[ROWS_SHOWN - 1].getBoundingClientRect().bottom - list.getBoundingClientRect().top + list.scrollTop}px`
          : ''
    }
    fit()
    // Titles wrap differently when the width changes.
    const resized = new ResizeObserver(() => requestAnimationFrame(fit))
    resized.observe(list)
    return () => resized.disconnect()
  })

  return (
    <div className="tema-items">
      <div className="item-list-sort-bar">
        <ItemListSortControls />
      </div>
      <div className="tema-item-groups" ref={listRef}>
        {ITEM_STATUS_LIST_ORDER.map((status) => {
          const group = sortListedItems(
            items.filter((item) => item.status === status),
            sort.field,
            sort.dir,
            () => tema.stage,
          )
          // While an Item is dragged the empty groups can take it.
          if (group.length === 0 && status !== 'todo' && !draggingId) return null
          const isOver = over && 'status' in over && over.status === status
          return (
            <section
              key={status}
              className={`tema-item-group status-${status} ${isOver ? 'drop-target' : ''}`.trim()}
              onDragOver={(e) => {
                if (e.defaultPrevented) return
                if (acceptInProject(e, tema.project_id)) {
                  setOver(dragged?.status === status ? null : { status })
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null)
              }}
              onDrop={(e) => {
                e.preventDefault()
                endDrag()
                // An Item of another Topic (from the sidebar) keeps its status.
                const item = items.find((i) => i.id === draggedItemId(e))
                if (item && item.status !== status) change(item, { status })
              }}
            >
              <h2 className="tema-item-group-heading">
                {optionLabel(statuses.find((s) => s.id === status), status)}
                <span className="muted small">{group.length}</span>
              </h2>
              <ul className="moc-items flat">
                {group.map((item, index) => (
                  <li
                    key={item.id}
                    className={
                      dragged && over && 'row' in over && over.row === item.id
                        ? group.indexOf(dragged) < index
                          ? 'drop-after'
                          : 'drop-before'
                        : undefined
                    }
                    onDragOver={(e) => {
                      // Rows take the drop only to reorder their own group.
                      if (dragged?.status === status && acceptInProject(e, tema.project_id)) {
                        setOver(dragged.id === item.id ? null : { row: item.id })
                      }
                    }}
                    onDrop={(e) => {
                      const itemId = draggedItemId(e)
                      const ids = group.map((i) => i.id)
                      if (!ids.includes(itemId)) return
                      e.preventDefault()
                      e.stopPropagation()
                      endDrag()
                      if (itemId !== item.id) reorder(moveInOrder(ids, itemId, item.id))
                    }}
                  >
                    <ItemButton
                      item={item}
                      // Changing the page inside dragstart cancels the drag.
                      onDragStart={() => window.setTimeout(() => setDraggingId(item.id))}
                      onDragEnd={endDrag}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
      {/* Outside the scrolling list, so it is always at hand. */}
      <ul className="moc-items flat tema-item-add">
        <li>
          <button
            type="button"
            className="add-inline add-action"
            onClick={() => create({ type: 'item', projectId: tema.project_id, temaId: tema.id })}
          >
            <IconPlus className="kind-icon" />{tr('Item')}</button>
        </li>
      </ul>
    </div>
  )
}
