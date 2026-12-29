import { useState, type DragEvent } from 'react'
import { useApp } from '../../app/AppContext'
import { useItemActions } from '../../app/useItemActions'
import { getTreeProject } from '../../db/projects'
import { sumTrackedMsForTopic } from '../../db/timeAndActivity'
import type { Item } from '../../db/types'
import { usePref } from '../../hooks/usePref'
import { itemListSortPref } from '../../lib/appPrefs'
import { acceptInProject, draggedItemId } from '../../lib/dnd'
import { formatTrackedDuration } from '../../lib/duration'
import { plural } from '../../lib/i18n/plural'
import { tr } from '../../lib/i18n/tr'
import { sortListedItems } from '../../lib/itemSort'
import { isOpenItemStatus, topicStatusRowClass } from '../../lib/itemStatus'
import type { TreeTopic } from '../../lib/tree'
import { Chevron } from '../common/Chevron'
import { ItemButton } from '../common/ItemButton'
import { ItemListSortControls } from '../common/ItemListSortControls'
import { IconPlus, IconQuickItems, IconTopic } from '../common/KindIcons'
import { TopicPriorityMark } from '../common/PriorityMark'

/** The Topics of a project and its Quick Items; dragging moves an Item among them. */
export function ProjectItems({ projectId }: { projectId: string }) {
  const { create } = useApp()
  const { move } = useItemActions()
  const [sort] = usePref(itemListSortPref)
  const project = getTreeProject(projectId)!

  const sorted = (items: Item[], topic: TreeTopic | null) =>
    sortListedItems(items, sort.field, sort.dir, topic ? () => topic.stage : undefined)
  const topics = project.topics.map((topic) => ({ ...topic, items: sorted(topic.items, topic) }))
  const quickItems = sorted(project.looseItems, null)

  /** Topic id, or 'quick', under the pointer while one of its Items is dragged. */
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const dropZone = (topicId: string | null) => ({
    onDragOver: (e: DragEvent) => {
      if (acceptInProject(e, projectId)) setDropTarget(topicId ?? 'quick')
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropTarget(null)
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      setDropTarget(null)
      const itemId = draggedItemId(e)
      if (itemId) move(itemId, projectId, topicId)
    },
  })

  return (
    <>
      <div className="topic-items">
        <div className="item-list-sort-bar">
          <ItemListSortControls />
        </div>

        <section className="moc-section">
          <div className="section-head">
            <h2>{tr('Topics')}</h2>
            <button
              type="button"
              className="add-action"
              onClick={() => create({ type: 'topic', projectId })}
            >
              <IconPlus className="kind-icon" />{tr('Topic')}</button>
          </div>
          {topics.length === 0 ? (
            <p className="empty-hint">{tr('No topics yet. Create one to group Items.')}</p>
          ) : null}
          <ul className="moc-list">
            {topics.map((topic) => (
              <li
                key={topic.id}
                className={`moc-topic ${topicStatusRowClass(topic.items)} ${dropTarget === topic.id ? 'drop-target' : ''}`.trim()}
                {...dropZone(topic.id)}
              >
                <TopicRow topic={topic} />
              </li>
            ))}
          </ul>
        </section>
      </div>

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
            onClick={() => create({ type: 'item', projectId, topicId: null })}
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
function TopicRow({ topic }: { topic: TreeTopic }) {
  const { open, create } = useApp()
  const [expanded, setExpanded] = useState(false)
  const openItems = topic.items.filter((item) => isOpenItemStatus(item.status)).length
  const tracked = formatTrackedDuration(sumTrackedMsForTopic(topic.id))
  return (
    <>
      <div className="moc-topic-row">
        <button
          type="button"
          className="ghost tiny twisty"
          title={expanded ? tr('Collapse') : tr('Expand')}
          aria-expanded={expanded}
          aria-label={
            expanded
              ? tr('Collapse Items in {0}', topic.title)
              : tr('Expand Items in {0}', topic.title)
          }
          onClick={() => setExpanded(!expanded)}
        >
          <Chevron open={expanded} />
        </button>
        <button
          type="button"
          className="moc-cluster"
          onClick={() => open({ kind: 'topic', id: topic.id })}
        >
          <strong>
            <IconTopic className="kind-icon" />
            <TopicPriorityMark priority={topic.priority} items={topic.items} />
            {topic.title}
          </strong>
          <span>
            {plural(topic.items.length, 'item', 'items')} · {openItems}{tr(' open')}
            {tr(' · tracked {0}', tracked)}
          </span>
        </button>
      </div>
      {expanded ? (
        <ul className="moc-items">
          {topic.items.map((item) => (
            <li key={item.id}>
              <ItemButton item={item} />
            </li>
          ))}
          <li>
            <button
              type="button"
              className="add-inline add-action"
              onClick={() => create({ type: 'item', projectId: topic.project_id, topicId: topic.id })}
            >
              <IconPlus className="kind-icon" />{tr('Item in this topic')}</button>
          </li>
        </ul>
      ) : null}
    </>
  )
}
