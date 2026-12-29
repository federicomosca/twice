import { useState, type DragEvent } from 'react'
import { useApp } from '../../app/AppContext'
import { useItemActions } from '../../app/useItemActions'
import type { Item, TreeProject } from '../../db/types'
import { acceptInProject, dragItemInProject, draggedItemId } from '../../lib/dnd'
import { tr } from '../../lib/i18n/tr'
import { quickItemsId } from '../../lib/tree'
import { isTopicComplete, itemVisualStatus, topicStatusRowClass } from '../../lib/itemStatus'
import { Chevron } from '../common/Chevron'
import { IconItem, IconPlus, IconProject, IconQuickItems, IconTopic } from '../common/KindIcons'
import { TopicPriorityMark } from '../common/PriorityMark'

type Props = {
  project: TreeProject
  /** The projects and Topics open in the tree. */
  openIds: ReadonlySet<string>
  onToggle: (id: string) => void
}

/** A project in the sidebar; an Item dragged onto a row moves there. */
export function ProjectBranch({ project, openIds, onToggle }: Props) {
  const { page, open, create } = useApp()
  const { move } = useItemActions()
  /** The row under the dragged Item. */
  const [dropTarget, setDropTarget] = useState<string | null>(null)

  const onScreen = (record: { id: string }) => 'id' in page && page.id === record.id
  // Finished work leaves the sidebar (it is still in the page of the project,
  // in Pickup, in the search…), but not while it is on screen.
  const topics = project.topics.filter(
    (topic) => !isTopicComplete(topic.items) || onScreen(topic) || topic.items.some(onScreen),
  )
  const quickItems = project.looseItems.filter((item) => item.status !== 'done' || onScreen(item))

  /** `topicId` null: among the Quick Items. */
  const dropZone = (row: string, topicId: string | null, className: string) => ({
    className: `${className} ${dropTarget === row ? 'drop-target' : ''}`.trim(),
    onDragOver: (e: DragEvent) => {
      if (acceptInProject(e, project.id)) setDropTarget(row)
    },
    onDragLeave: () => setDropTarget(null),
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      setDropTarget(null)
      const itemId = draggedItemId(e)
      if (itemId) move(itemId, project.id, topicId)
    },
  })

  const twisty = (id: string) => (
    <button
      type="button"
      className="ghost tiny twisty"
      title={openIds.has(id) ? tr('Collapse') : tr('Expand')}
      onClick={() => onToggle(id)}
    >
      <Chevron open={openIds.has(id)} />
    </button>
  )
  const quickId = quickItemsId(project.id)
  const addQuickItem = () => create({ type: 'item', projectId: project.id, topicId: null })
  const items = (list: Item[]) =>
    list.map((item) => (
      <button
        key={item.id}
        type="button"
        className={`tree-btn item ${onScreen(item) ? 'active' : ''}`}
        draggable
        onDragStart={(e) => dragItemInProject(e, item.id, project.id)}
        onClick={() => open({ kind: 'item', id: item.id })}
      >
        <IconItem
          className={`kind-icon item-icon ${itemVisualStatus(item)}`}
          status={itemVisualStatus(item)}
        />
        <span className="item-title">{item.title}</span>
      </button>
    ))

  return (
    <div className="tree-project">
      <div {...dropZone('project', null, 'tree-row')}>
        {twisty(project.id)}
        <button
          type="button"
          className={`tree-btn project ${page.kind === 'project' && onScreen(project) ? 'active' : ''}`}
          onClick={() => {
            open({ kind: 'project', id: project.id })
            onToggle(project.id)
          }}
        >
          <IconProject className="kind-icon" />
          <span className="tree-label">{project.name}</span>
        </button>
        <AddButton
          label={tr('New topic')}
          onClick={() => create({ type: 'topic', projectId: project.id })}
        />
      </div>

      {openIds.has(project.id) ? (
        <div className="tree-children level-1">
          {topics.map((topic) => (
            <div key={topic.id} className="tree-cluster">
              <div {...dropZone(topic.id, topic.id, 'tree-row')}>
                {twisty(topic.id)}
                <button
                  type="button"
                  className={`tree-btn cluster ${topicStatusRowClass(topic.items)} ${onScreen(topic) ? 'active' : ''}`.trim()}
                  onClick={() => {
                    open({ kind: 'topic', id: topic.id })
                    onToggle(topic.id)
                  }}
                >
                  <IconTopic className="kind-icon" />
                  <TopicPriorityMark priority={topic.priority} items={topic.items} />
                  <span className="tree-label">{topic.title}</span>
                </button>
                <AddButton
                  label={tr('New Item')}
                  onClick={() => create({ type: 'item', projectId: project.id, topicId: topic.id })}
                />
              </div>
              {openIds.has(topic.id) ? (
                <div className="tree-children level-2">{items(topic.items)}</div>
              ) : null}
            </div>
          ))}

          {/* With no Quick Items, only the way to add one; an Item can be dropped on it. */}
          <div {...dropZone('quick', null, 'tree-cluster')}>
            <div className="tree-row">
              {quickItems.length > 0 ? (
                <>
                  {twisty(quickId)}
                  <button
                    type="button"
                    className="tree-btn cluster tree-loose-label"
                    aria-expanded={openIds.has(quickId)}
                    onClick={() => onToggle(quickId)}
                  >
                    <IconQuickItems className="kind-icon" />
                    <span className="tree-label">{tr('Quick Items')}</span>
                  </button>
                  <AddButton label={tr('New Quick Item')} onClick={addQuickItem} />
                </>
              ) : (
                <>
                  <span className="tree-row-spacer" aria-hidden />
                  <button type="button" className="tree-btn cluster tree-quick-add" onClick={addQuickItem}>
                    <IconPlus className="kind-icon" />
                    <span className="tree-label">{tr('Quick Item')}</span>
                  </button>
                </>
              )}
            </div>
            {quickItems.length > 0 && openIds.has(quickId) ? (
              <div className="tree-children level-2">{items(quickItems)}</div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="ghost tiny" title={label} aria-label={label} onClick={onClick}>
      <IconPlus className="kind-icon" />
    </button>
  )
}
