import { useMemo } from 'react'
import { useApp } from '../../app/AppContext'
import {
  listSchematicPickup,
  type SchematicGroup,
  type SchematicTemaSection,
} from '../../db/pickup'
import { moveHotProject, setProjectHot } from '../../db/projects'
import { IconPlus, IconTema } from '../common/KindIcons'
import { temaStatusRowClass } from '../../lib/itemStatus'
import { TemaPriorityMark } from '../common/PriorityMark'
import { StatusMark } from '../common/StatusMark'
import { tr } from '../../lib/i18n/tr'
import { PageHelp } from '../common/PageHelp'
import { PaneBackNav } from '../common/PaneBackNav'

export function SchematicView() {
  const { tree, unassignedProjects, open, refresh, tick } = useApp()
  const { active: groups, inactive: suspended } = useMemo(() => listSchematicPickup(), [tick])
  const empty = unassignedProjects.length === 0 && tree.every((a) => a.projects.length === 0)
  const hot = groups.filter((g) => g.project.hot)
  const rest = groups.filter((g) => !g.project.hot)

  return (
    <div className="pane schematic-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav />
          <div className="page-title">
            <h1>{tr('Pickup')}</h1>
            <PageHelp page="pickup" />
          </div>
        </div>
      </header>

      {groups.length === 0 && suspended.length === 0 ? (
        <>
          <p className="empty-hint">{tr('No open tasks.')}</p>
          {empty ? (
            <button type="button" className="add-action" onClick={() => open({ kind: 'new-project' })}>
              <IconPlus className="kind-icon" />
              {tr('Create my first project')}
            </button>
          ) : null}
        </>
      ) : (
        <>
          {hot.length > 0 && (
            <section className="schematic-block">
              <h2 className="schematic-heading hot">{tr('HOT')}</h2>
              {hot.map((g, index) => (
                <SchematicProject
                  key={g.project.id}
                  group={g}
                  reorder={{
                    canUp: index > 0,
                    canDown: index < hot.length - 1,
                    onMove: (direction) => {
                      if (moveHotProject(g.project.id, direction)) refresh()
                    },
                  }}
                />
              ))}
            </section>
          )}
          {groups.length > 0 ? (
            <section className="schematic-block">
              {rest.map((g) => (
                <SchematicProject
                  key={g.project.id}
                  group={g}
                />
              ))}
              {rest.length === 0 && hot.length > 0 ? (
                <p className="empty-hint">{tr('No other open projects.')}</p>
              ) : null}
            </section>
          ) : null}
          {suspended.length > 0 ? (
            <section className="schematic-block schematic-block-suspended">
              {suspended.map((g) => (
                <SchematicProject
                  key={`suspended:${g.project.id}`}
                  group={g}
                  createActions={false}
                />
              ))}
            </section>
          ) : null}
        </>
      )}
    </div>
  )
}

function SchematicProject({
  group,
  reorder,
  createActions = true,
}: {
  group: SchematicGroup
  reorder?: {
    canUp: boolean
    canDown: boolean
    onMove: (direction: 'up' | 'down') => void
  }
  createActions?: boolean
}) {
  const { open, create, refresh } = useApp()
  return (
    <article className={`schematic-project ${group.project.hot ? 'is-hot' : ''}`}>
      <header className="schematic-project-head">
        <div>
          {group.accountName ? (
            <p className="eyebrow">{group.accountName}</p>
          ) : null}
          <button
            type="button"
            className="schematic-project-name"
            onClick={() => open({ kind: 'project', id: group.project.id })}
          >
            {group.project.name}
          </button>
        </div>
        <div className="schematic-project-actions">
          {reorder ? (
            <div className="schematic-reorder" role="group" aria-label={tr('Reorder Hot project')}>
              <button
                type="button"
                className="ghost schematic-move"
                onClick={() => reorder.onMove('up')}
                disabled={!reorder.canUp}
                title={tr('Move up')}
                aria-label={tr('Move Hot project up')}
              >
                ↑
              </button>
              <button
                type="button"
                className="ghost schematic-move"
                onClick={() => reorder.onMove('down')}
                disabled={!reorder.canDown}
                title={tr('Move down')}
                aria-label={tr('Move Hot project down')}
              >
                ↓
              </button>
            </div>
          ) : null}
          <button
            type="button"
            className={`ghost hot-toggle ${group.project.hot ? 'on' : ''}`}
            onClick={() => {
              setProjectHot(group.project.id, !group.project.hot)
              refresh()
            }}
            title={group.project.hot ? tr('Unmark HOT') : tr('Mark HOT')}
            aria-pressed={group.project.hot}
          >{tr('HOT')}</button>
        </div>
      </header>
      {group.sections.length === 0 ? (
        <p className="muted small">{tr('No open Items')}</p>
      ) : (
        <div className="schematic-tema-list">
          {group.sections.map((section) => (
            <SchematicTemaBlock
              key={section.temaId ?? 'quick-items'}
              projectId={group.project.id}
              section={section}
              createActions={createActions}
            />
          ))}
        </div>
      )}
      {createActions ? (
        <button
          type="button"
          className="add-inline add-action schematic-new-tema"
          onClick={() => create({ type: 'tema', projectId: group.project.id })}
        >
          <IconPlus className="kind-icon" />{tr('New Topic')}</button>
      ) : null}
    </article>
  )
}

function SchematicTemaBlock({
  projectId,
  section,
  createActions = true,
}: {
  projectId: string
  section: SchematicTemaSection
  createActions?: boolean
}) {
  const { open, create } = useApp()
  const isTema = section.temaId != null
  return (
    <div className="schematic-tema">
      {isTema ? (
        <button
          type="button"
          className={`schematic-tema-heading schematic-tema-link ${temaStatusRowClass(section.itemStatuses)}`.trim()}
          onClick={() => open({ kind: 'tema', id: section.temaId! })}
        >
          <IconTema className="kind-icon" />
          <TemaPriorityMark priority={section.temaPriority} />
          {section.temaTitle}
        </button>
      ) : (
        <h3 className="schematic-tema-heading">
          {section.temaTitle}
        </h3>
      )}
      <ul className="moc-items flat schematic-items">
        {section.openItems.map((item) => (
          <li key={item.id}>
            <button type="button" onClick={() => open({ kind: 'item', id: item.id })}>
              <StatusMark
                status={item.status}
                toRelease={item.to_release}
                stage={item.stage}
              />
              {item.title}
            </button>
          </li>
        ))}
        {isTema && createActions ? (
          <li>
            <button
              type="button"
              className="add-inline add-action"
              onClick={() => create({ type: 'item', projectId, temaId: section.temaId })}
            >
              <IconPlus className="kind-icon" />{tr('New Item')}</button>
          </li>
        ) : null}
      </ul>
    </div>
  )
}
