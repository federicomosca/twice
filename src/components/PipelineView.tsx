import { useState, type CSSProperties } from 'react'
import type { Item, TreeAccount, TreeProject } from '../db/types'
import { updateItem } from '../db/items'
import { getWorkspaceEntityConfig } from '../db/vaultConfig'
import { acceptToStage, dragItemToStage, draggedItemId } from '../lib/dnd'
import {
  topicItemsToGo,
  visiblePipelineColumns,
  type PipelineColumn,
} from '../lib/pipelineColumns'
import { optionLabel } from '../lib/workspaceEntityConfig'
import { IconItem, IconTema } from './KindIcons'
import { tr } from '../lib/i18n/tr'
import { PageHelp } from './PageHelp'
import { PaneBackNav } from './PaneBackNav'

type Props = {
  tree: TreeAccount[]
  unassignedProjects?: TreeProject[]
  onOpenTema: (id: string) => void
  onOpenItem: (id: string) => void
  /** Called after a component is promoted so the tree reloads. */
  onChanged: () => void
  onBack: () => void
  backLabel?: string
}

/** Where a promoted component goes next (custom stages are changed by hand). */
const NEXT_STAGE: Record<string, 'collaudo' | 'produzione'> = {
  sviluppo: 'collaudo',
  collaudo: 'produzione',
}

type Group = {
  key: string
  temaId: string | null
  title: string
  context: string
  /** Items still keeping the Topic open (0 for Quick Items). */
  toGo: number
  items: Item[]
}

type Collected = {
  columns: Record<PipelineColumn, Group[]>
}

function columnOf(item: Item): PipelineColumn {
  if (!item.stage || item.stage === 'sviluppo') return 'sviluppo'
  if (item.stage === 'collaudo') return 'collaudo'
  if (item.stage === 'produzione') return 'produzione'
  return 'custom'
}

/**
 * Done + flagged items grouped by Tema. Those in production stay until their
 * Topic is closed; a Quick Item has no Topic and leaves at once.
 */
function collect(
  tree: TreeAccount[],
  unassigned: TreeProject[],
): Collected {
  const columns: Record<PipelineColumn, Group[]> = {
    sviluppo: [],
    collaudo: [],
    produzione: [],
    custom: [],
  }

  const add = (
    col: PipelineColumn,
    temaId: string | null,
    title: string,
    context: string,
    item: Item,
    toGo: number,
  ) => {
    const key = `${temaId ?? `loose:${item.project_id}`}`
    let group = columns[col].find((g) => g.key === key)
    if (!group) {
      group = { key, temaId, title, context, toGo, items: [] }
      columns[col].push(group)
    }
    group.items.push(item)
  }

  const visit = (project: TreeProject, accountName: string) => {
    const context = accountName ? `${accountName} · ${project.name}` : project.name
    const take = (item: Item, tema: TreeProject['temi'][number] | null) => {
      if (item.status !== 'done' || !item.to_release) return
      const toGo = tema ? topicItemsToGo(tema.items) : 0
      // Closed (or no Topic): nothing left to wait for.
      if (item.stage === 'produzione' && toGo === 0) return
      add(
        columnOf(item),
        tema?.id ?? null,
        tema?.title ?? tr('Quick Items'),
        context,
        item,
        toGo,
      )
    }
    for (const tema of project.temi) {
      for (const item of tema.items) take(item, tema)
    }
    for (const item of project.looseItems) take(item, null)
  }

  for (const account of tree) {
    for (const project of account.projects) visit(project, account.name)
  }
  for (const project of unassigned) visit(project, '')
  return { columns }
}

export function PipelineView({
  tree,
  unassignedProjects = [],
  onOpenTema,
  onOpenItem,
  onChanged,
  onBack,
  backLabel = tr('Home'),
}: Props) {
  const { stages, item_custom_stage: customStageAllowed } =
    getWorkspaceEntityConfig()
  const stageLabel = (stage: string) => {
    const opt = stages.find((s) => s.id === stage)
    return opt ? optionLabel(opt, stage) : stage
  }
  const { columns } = collect(tree, unassignedProjects)
  const countIn = (col: PipelineColumn) =>
    columns[col].reduce((n, g) => n + g.items.length, 0)
  const visible = visiblePipelineColumns(customStageAllowed, countIn('custom'))
  const total = visible.reduce((n, c) => n + countIn(c), 0)

  /** Column under the pointer while a component that can go there is dragged. */
  const [dropCol, setDropCol] = useState<PipelineColumn | null>(null)

  const dropOn = (itemId: string, stage: PipelineColumn) => {
    if (stage !== 'collaudo' && stage !== 'produzione') return
    // Status stays Done: only the stage moves.
    updateItem(itemId, { stage })
    onChanged()
  }

  const promote = (item: Item) => {
    const next = NEXT_STAGE[item.stage ?? 'sviluppo']
    if (!next) return
    // Status stays Done: only the stage moves.
    updateItem(item.id, { stage: next })
    onChanged()
  }

  return (
    <div className="pane pipeline-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav backLabel={backLabel} onBack={onBack} />
          <div className="page-title">
            <h1>{tr('Pipeline')}</h1>
            <PageHelp page="pipeline" />
          </div>
        </div>
      </header>

      {total === 0 ? (
        <p className="muted empty-hint">{tr('Nothing to promote. Mark an Item as ')}<strong>{tr('Release')}</strong>{tr(' and set it to Done: it will show up here.')}</p>
      ) : null}

      <div
        className="pipeline-board"
        style={{ '--pipeline-cols': visible.length } as CSSProperties}
      >
        {visible.map((col) => {
          const groups = columns[col]
          const heading = col === 'custom' ? tr('Custom') : stageLabel(col)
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
                <h2>{heading}</h2>
                <span className="muted small">{countIn(col)}</span>
              </header>
              {col === 'custom' && !customStageAllowed ? (
                <p className="muted small pipeline-col-note">{tr('Custom stage is off for Items. This column goes away once these move to another stage: open one to change it.')}</p>
              ) : null}
              <ul>
                {groups.map((group) => (
                  <li key={`${col}:${group.key}`} className="pipeline-tema-group">
                    <div className="pipeline-tema-title">
                      <span className="pipeline-tema-name">
                        {group.temaId ? (
                          <button
                            type="button"
                            className="linkish"
                            onClick={() => onOpenTema(group.temaId!)}
                          >
                            <IconTema className="kind-icon" /> {group.title}
                          </button>
                        ) : (
                          <span>{group.title}</span>
                        )}
                      </span>
                      {col === 'produzione' ? (
                        <span className="pipeline-to-go">{tr('{0} to go', group.toGo)}</span>
                      ) : null}
                      <span className="muted small"> {group.context}</span>
                    </div>
                    <ul className="pipeline-comp-list">
                      {group.items.map((item) => {
                        const next = NEXT_STAGE[item.stage ?? 'sviluppo']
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
                              onClick={() => onOpenItem(item.id)}
                            >
                              <IconItem className="kind-icon" />
                              <span className="pipeline-comp-text">
                                {item.crm_artifact?.trim() ? (
                                  <span className="pipeline-artifact-chip">
                                    {item.crm_artifact}
                                  </span>
                                ) : (
                                  <span className="pipeline-comp-title">
                                    {item.title}
                                  </span>
                                )}
                              </span>
                              {col === 'custom' && item.stage ? (
                                <span className="pipeline-custom-stage">
                                  {item.stage}
                                </span>
                              ) : null}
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
