import { useState, type DragEvent } from 'react'
import { useApp } from '../../app/AppContext'
import { useItemActions } from '../../app/useItemActions'
import { getTreeProject } from '../../db/projects'
import { sumTrackedMsForTema } from '../../db/timeAndActivity'
import type { Item } from '../../db/types'
import { usePref } from '../../hooks/usePref'
import { itemListSortPref } from '../../lib/appPrefs'
import { acceptInProject, draggedItemId } from '../../lib/dnd'
import { formatTrackedDuration } from '../../lib/duration'
import { plural } from '../../lib/i18n/plural'
import { tr } from '../../lib/i18n/tr'
import { sortListedItems } from '../../lib/itemSort'
import { isOpenItemStatus, temaStatusRowClass } from '../../lib/itemStatus'
import type { TreeTema } from '../../lib/tree'
import { Chevron } from '../common/Chevron'
import { ItemButton } from '../common/ItemButton'
import { ItemListSortControls } from '../common/ItemListSortControls'
import { IconPlus, IconQuickItems, IconTema } from '../common/KindIcons'
import { TemaPriorityMark } from '../common/PriorityMark'

/** The Topics of a project and its Quick Items; dragging moves an Item among them. */
export function ProjectItems({ projectId }: { projectId: string }) {
  const { create } = useApp()
  const { move } = useItemActions()
  const [sort] = usePref(itemListSortPref)
  const { temi, looseItems } = getTreeProject(projectId)!

  const sorted = (items: Item[], tema: TreeTema | null) =>
    sortListedItems(items, sort.field, sort.dir, tema ? () => tema.stage : undefined)
  const topics = temi.map((tema) => ({ ...tema, items: sorted(tema.items, tema) }))
  const quickItems = sorted(looseItems, null)

  /** Topic id, or 'quick', under the pointer while one of its Items is dragged. */
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const dropZone = (temaId: string | null) => ({
    onDragOver: (e: DragEvent) => {
      if (acceptInProject(e, projectId)) setDropTarget(temaId ?? 'quick')
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropTarget(null)
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      setDropTarget(null)
      const itemId = draggedItemId(e)
      if (itemId) move(itemId, projectId, temaId)
    },
  })

  return (
    <>
      <div className="item-list-sort-bar">
        <ItemListSortControls />
      </div>

      <section className="moc-section">
        <div className="section-head">
          <h2>{tr('Topics')}</h2>
          <button
            type="button"
            className="add-action"
            onClick={() => create({ type: 'tema', projectId })}
          >
            <IconPlus className="kind-icon" />{tr('Topic')}</button>
        </div>
        {topics.length === 0 ? (
          <p className="empty-hint">{tr('No topics yet. Create one to group Items.')}</p>
        ) : null}
        <ul className="moc-list">
          {topics.map((tema) => (
            <li
              key={tema.id}
              className={`moc-tema ${temaStatusRowClass(tema.items)} ${dropTarget === tema.id ? 'drop-target' : ''}`.trim()}
              {...dropZone(tema.id)}
            >
              <TopicRow tema={tema} />
            </li>
          ))}
        </ul>
      </section>

      <section
        className={`moc-section ${dropTarget === 'quick' ? 'drop-target' : ''}`.trim()}
        {...dropZone(null)}
      >
        <div className="section-head">
          <h2 className="section-head-title">
            <IconQuickItems className="kind-icon" />{tr('Quick Items')}</h2>
          <button
            type="button"
            className="ghost add-action"
            onClick={() => create({ type: 'item', projectId, temaId: null })}
          >
            <IconPlus className="kind-icon" />{tr('Quick Item')}</button>
        </div>
        {quickItems.length === 0 ? (
          <p className="empty-hint">{tr('No Quick Items outside topics.')}</p>
        ) : (
          <ul className="moc-items flat">
            {quickItems.map((item) => (
              <li key={item.id}>
                <ItemButton item={item} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

/** A Topic, closed at first, with its Items inside. */
function TopicRow({ tema }: { tema: TreeTema }) {
  const { open, create } = useApp()
  const [expanded, setExpanded] = useState(false)
  const openItems = tema.items.filter((item) => isOpenItemStatus(item.status)).length
  const tracked = formatTrackedDuration(sumTrackedMsForTema(tema.id))
  return (
    <>
      <div className="moc-tema-row">
        <button
          type="button"
          className="ghost tiny twisty"
          title={expanded ? tr('Collapse') : tr('Expand')}
          aria-expanded={expanded}
          aria-label={
            expanded
              ? tr('Collapse Items in {0}', tema.title)
              : tr('Expand Items in {0}', tema.title)
          }
          onClick={() => setExpanded(!expanded)}
        >
          <Chevron open={expanded} />
        </button>
        <button
          type="button"
          className="moc-cluster"
          onClick={() => open({ kind: 'tema', id: tema.id })}
        >
          <strong>
            <IconTema className="kind-icon" />
            <TemaPriorityMark priority={tema.priority} items={tema.items} />
            {tema.title}
          </strong>
          <span>
            {plural(tema.items.length, 'item', 'items')} · {openItems}{tr(' open')}
            {tr(' · tracked {0}', tracked)}
          </span>
        </button>
      </div>
      {expanded ? (
        <ul className="moc-items">
          {tema.items.map((item) => (
            <li key={item.id}>
              <ItemButton item={item} />
            </li>
          ))}
          <li>
            <button
              type="button"
              className="add-inline add-action"
              onClick={() => create({ type: 'item', projectId: tema.project_id, temaId: tema.id })}
            >
              <IconPlus className="kind-icon" />{tr('Item in this topic')}</button>
          </li>
        </ul>
      ) : null}
    </>
  )
}
