import { useMemo } from 'react'
import {
  listSchematicPickup,
  type SchematicGroup,
  type SchematicTemaSection,
} from '../db/pickup'
import { moveHotProject, setProjectHot } from '../db/projects'
import { getWorkspaceEntityConfig } from '../db/vaultConfig'
import { IconPlus, IconTema } from './KindIcons'
import { temaStatusRowClass } from '../lib/itemStatus'
import { ListPriorityMark } from './PriorityMark'
import { StatusMark } from './StatusMark'
import { tr } from '../lib/i18n/tr'
import { PageHelp } from './PageHelp'
import { PaneBackNav } from './PaneBackNav'

type Props = {
  /** Bump to refresh after mutations. */
  tick: number
  onBack: () => void
  backLabel?: string
  onOpenProject: (id: string) => void
  onOpenTema: (id: string) => void
  onOpenItem: (id: string) => void
  /** Create item already bound to project + Tema (temaId null = Quick Items). */
  onCreateItem: (projectId: string, temaId: string | null) => void
  /** Create Tema already bound to this project. */
  onCreateTema: (projectId: string) => void
  onChanged: () => void
  /** Set while the vault has no projects: the empty page offers to create one. */
  onCreateFirstProject?: () => void
}

export function SchematicView({
  tick,
  onBack,
  backLabel = tr('Home'),
  onOpenProject,
  onOpenTema,
  onOpenItem,
  onCreateItem,
  onCreateTema,
  onChanged,
  onCreateFirstProject,
}: Props) {
  const { active: groups, inactive: suspended } = useMemo(
    () => listSchematicPickup(),
    [tick],
  )
  const hot = groups.filter((g) => g.project.hot)
  const rest = groups.filter((g) => !g.project.hot)

  return (
    <div className="pane schematic-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav backLabel={backLabel} onBack={onBack} />
          <div className="page-title">
            <h1>{tr('Pickup')}</h1>
            <PageHelp page="pickup" />
          </div>
        </div>
      </header>

      {groups.length === 0 && suspended.length === 0 ? (
        <>
          <p className="empty-hint">{tr('No open tasks.')}</p>
          {onCreateFirstProject ? (
            <button type="button" className="add-action" onClick={onCreateFirstProject}>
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
                  onOpenProject={onOpenProject}
                  onOpenTema={onOpenTema}
                  onOpenItem={onOpenItem}
                  onCreateItem={onCreateItem}
                  onCreateTema={onCreateTema}
                  onToggleHot={() => {
                    setProjectHot(g.project.id, false)
                    onChanged()
                  }}
                  reorder={{
                    canUp: index > 0,
                    canDown: index < hot.length - 1,
                    onMove: (direction) => {
                      if (moveHotProject(g.project.id, direction)) onChanged()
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
                  onOpenProject={onOpenProject}
                  onOpenTema={onOpenTema}
                  onOpenItem={onOpenItem}
                  onCreateItem={onCreateItem}
                  onCreateTema={onCreateTema}
                  onToggleHot={() => {
                    setProjectHot(g.project.id, !g.project.hot)
                    onChanged()
                  }}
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
                  onOpenProject={onOpenProject}
                  onOpenTema={onOpenTema}
                  onOpenItem={onOpenItem}
                  onCreateItem={onCreateItem}
                  onCreateTema={onCreateTema}
                  onToggleHot={() => {
                    setProjectHot(g.project.id, !g.project.hot)
                    onChanged()
                  }}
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
  onOpenProject,
  onOpenTema,
  onOpenItem,
  onCreateItem,
  onCreateTema,
  onToggleHot,
  reorder,
  createActions = true,
}: {
  group: SchematicGroup
  onOpenProject: (id: string) => void
  onOpenTema: (id: string) => void
  onOpenItem: (id: string) => void
  onCreateItem: (projectId: string, temaId: string | null) => void
  onCreateTema: (projectId: string) => void
  onToggleHot: () => void
  reorder?: {
    canUp: boolean
    canDown: boolean
    onMove: (direction: 'up' | 'down') => void
  }
  createActions?: boolean
}) {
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
            onClick={() => onOpenProject(group.project.id)}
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
            onClick={onToggleHot}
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
              onOpenTema={onOpenTema}
              onOpenItem={onOpenItem}
              onCreateItem={onCreateItem}
              createActions={createActions}
            />
          ))}
        </div>
      )}
      {createActions ? (
        <button
          type="button"
          className="add-inline add-action schematic-new-tema"
          onClick={() => onCreateTema(group.project.id)}
        >
          <IconPlus className="kind-icon" />{tr('New Topic')}</button>
      ) : null}
    </article>
  )
}

function SchematicTemaBlock({
  projectId,
  section,
  onOpenTema,
  onOpenItem,
  onCreateItem,
  createActions = true,
}: {
  projectId: string
  section: SchematicTemaSection
  onOpenTema: (id: string) => void
  onOpenItem: (id: string) => void
  onCreateItem: (projectId: string, temaId: string | null) => void
  createActions?: boolean
}) {
  const isTema = section.temaId != null
  return (
    <div className="schematic-tema">
      {isTema ? (
        <button
          type="button"
          className={`schematic-tema-heading schematic-tema-link ${temaStatusRowClass(section.itemStatuses)}`.trim()}
          onClick={() => onOpenTema(section.temaId!)}
        >
          <IconTema className="kind-icon" />
          <ListPriorityMark
            priority={section.temaPriority}
            enabled={getWorkspaceEntityConfig().tema_priority}
          />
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
            <button type="button" onClick={() => onOpenItem(item.id)}>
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
              onClick={() => onCreateItem(projectId, section.temaId)}
            >
              <IconPlus className="kind-icon" />{tr('New Item')}</button>
          </li>
        ) : null}
      </ul>
    </div>
  )
}
