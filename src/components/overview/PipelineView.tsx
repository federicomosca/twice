import { useState, type CSSProperties } from 'react'
import { useApp } from '../../app/AppContext'
import type { Item, Tree } from '../../db/types'
import { updateItem } from '../../db/items'
import { getVaultEntityConfig } from '../../db/vaultConfig'
import { acceptToStage, dragItemToStage, draggedItemId } from '../../lib/dnd'
import { topicItemsToGo } from '../../lib/itemStatus'
import { optionLabel, type LabeledOption } from '../../lib/vaultEntityConfig'
import { IconTopic } from '../common/KindIcons'
import { ItemIcon } from '../common/StatusMark'
import { projectItems, treeProjects } from '../../lib/tree'
import { tr } from '../../lib/i18n/tr'
import { PageHeader } from '../common/PageHeader'

/** Where a promoted component goes next (from a stage of the user, by hand). */
const NEXT_STAGE: Record<string, 'testing' | 'production'> = {
  development: 'testing',
  testing: 'production',
}

type Group = {
  key: string
  topicId: string | null
  title: string
  context: string
  /** Items still keeping the Topic open (0 for Quick Items). */
  toGo: number
  items: Item[]
}

/**
 * Done + flagged items grouped by Topic. Those in production stay until their
 * Topic is closed; a Quick Item has no Topic and leaves at once.
 */
function collect(tree: Tree, stages: LabeledOption[]): Record<string, Group[]> {
  const columns: Record<string, Group[]> = Object.fromEntries(stages.map(({ id }) => [id, []]))

  const add = (
    col: string,
    topicId: string | null,
    title: string,
    context: string,
    item: Item,
    toGo: number,
  ) => {
    const key = `${topicId ?? `loose:${item.project_id}`}`
    columns[col] ??= []
    let group = columns[col].find((g) => g.key === key)
    if (!group) {
      group = { key, topicId, title, context, toGo, items: [] }
      columns[col].push(group)
    }
    group.items.push(item)
  }

  for (const { project, account } of treeProjects(tree)) {
    const context = account ? `${account.name} · ${project.name}` : project.name
    for (const { item, topic } of projectItems(project)) {
      if (item.status !== 'done' || !item.to_release) continue
      const toGo = topic ? topicItemsToGo(topic.items) : 0
      // Closed (or no Topic): nothing left to wait for.
      if (item.stage === 'production' && toGo === 0) continue
      const title = topic?.title ?? tr('Quick Items')
      add(item.stage || 'development', topic?.id ?? null, title, context, item, toGo)
    }
  }
  return columns
}

export function PipelineView() {
  const { tree, open, refresh } = useApp()
  const { stages } = getVaultEntityConfig()
  const stageLabel = (stage: string) => optionLabel(stages.find((s) => s.id === stage), stage)
  const columns = collect(tree, stages)
  const countIn = (col: string) =>
    columns[col].reduce((n, g) => n + g.items.length, 0)
  /** Those of the app, then each stage of the user with something in it. */
  const visible = Object.keys(columns)
  const total = visible.reduce((n, c) => n + countIn(c), 0)

  /** Column under the pointer while a component that can go there is dragged. */
  const [dropCol, setDropCol] = useState<string | null>(null)

  const dropOn = (itemId: string, stage: string) => {
    if (stage !== 'testing' && stage !== 'production') return
    // Status stays Done: only the stage moves.
    updateItem(itemId, { stage })
    refresh()
  }

  const promote = (item: Item) => {
    const next = NEXT_STAGE[item.stage ?? 'development']
    if (!next) return
    // Status stays Done: only the stage moves.
    updateItem(item.id, { stage: next })
    refresh()
  }

  return (
    <div className="pane">
      <PageHeader title={tr('Pipeline')} help="pipeline" />

      {total === 0 ? (
        <p className="muted empty-hint">{tr('Nothing to promote. Mark an Item as ')}<strong>{tr('Release')}</strong>{tr(' and set it to Done: it will show up here.')}</p>
      ) : null}

      <div
        className="pipeline-board"
        style={{ '--pipeline-cols': visible.length } as CSSProperties}
      >
        {visible.map((col) => {
          const groups = columns[col]
          return (
            <section
              key={col}
              className={`pipeline-col ${dropCol === col ? 'drop-target' : ''}`.trim()}
              data-stage={col}
              onDragOver={(e) => {
                if (acceptToStage(e, col)) setDropCol(col)
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null))
                  setDropCol(null)
              }}
              onDrop={(e) => {
                e.preventDefault()
                setDropCol(null)
                const itemId = draggedItemId(e)
                if (itemId) dropOn(itemId, col)
              }}
            >
              <header>
                <h2>{stageLabel(col)}</h2>
                <span className="muted small">{countIn(col)}</span>
              </header>
              <ul>
                {groups.map((group) => (
                  <li key={`${col}:${group.key}`} className="pipeline-topic-group">
                    <div className="pipeline-topic-title">
                      {group.topicId ? (
                        <button
                          type="button"
                          className="linkish"
                          onClick={() => open({ kind: 'topic', id: group.topicId! })}
                        >
                          <IconTopic className="kind-icon" /> {group.title}
                        </button>
                      ) : (
                        <span>{group.title}</span>
                      )}
                      {col === 'production' ? (
                        <span className="pipeline-to-go">{tr('{0} to go', group.toGo)}</span>
                      ) : null}
                      <span className="muted small"> {group.context}</span>
                    </div>
                    <ul className="pipeline-comp-list">
                      {group.items.map((item) => {
                        const next = NEXT_STAGE[item.stage ?? 'development']
                        return (
                          <li
                            key={item.id}
                            className="pipeline-comp"
                            draggable={Boolean(next)}
                            onDragStart={(e) => {
                              if (next) dragItemToStage(e, item.id, next)
                            }}
                          >
                            <button
                              type="button"
                              className="linkish pipeline-comp-open"
                              onClick={() => open({ kind: 'item', id: item.id })}
                            >
                              <ItemIcon item={item} />
                              <span className="pipeline-comp-text">
                                {item.crm_artifact?.trim() ? (
                                  <span className="pipeline-artifact-chip one-line">
                                    {item.crm_artifact}
                                  </span>
                                ) : (
                                  <span className="pipeline-comp-title">
                                    {item.title}
                                  </span>
                                )}
                              </span>
                            </button>
                            {next ? (
                              <button
                                type="button"
                                className="pipeline-promote"
                                title={tr('Move to {0}', stageLabel(next))}
                                aria-label={tr('Move {0} to {1}', item.crm_artifact?.trim() || item.title, stageLabel(next))}
                                onClick={() => promote(item)}
                              >
                                →
                              </button>
                            ) : null}
                          </li>
                        )
                      })}
                    </ul>
                  </li>
                ))}
                {groups.length === 0 && (
                  <li className="empty-hint">{tr('Nothing waiting')}</li>
                )}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}
