import { useMemo } from 'react'
import {
  getWorkspaceEntityConfig,
  listSchematicOpenTasks,
  listSchematicSuspendedTasks,
  moveHotProject,
  setProjectHot,
  type SchematicGroup,
  type SchematicTemaSection,
} from '../db/queries'
import { IconPlus, IconTema } from './KindIcons'
import { temaStatusRowClass } from '../lib/itemStatus'
import { ListPriorityMark } from './PriorityMark'
import { StatusMark } from './StatusMark'

type Props = {
  /** Bump to refresh after mutations. */
  tick: number
  onBack: () => void
  onOpenProject: (id: string) => void
  onOpenTema: (id: string) => void
  onOpenItem: (id: string) => void
  /** Create item already bound to project + Tema (temaId null = Quick Items). */
  onCreateItem: (projectId: string, temaId: string | null) => void
  /** Create Tema already bound to this project. */
  onCreateTema: (projectId: string) => void
  onChanged: () => void
}

export function SchematicView({
  tick,
  onBack,
  onOpenProject,
  onOpenTema,
  onOpenItem,
  onCreateItem,
  onCreateTema,
  onChanged,
}: Props) {
  const groups = useMemo(() => listSchematicOpenTasks(), [tick])
  const suspended = useMemo(() => listSchematicSuspendedTasks(), [tick])
  const hot = groups.filter((g) => g.project.hot)
  const rest = groups.filter((g) => !g.project.hot)

  return (
    <div className="pane schematic-pane">
      <header className="pane-header">
        <div>
          <button type="button" className="linkish" onClick={onBack}>
            ← Home
          </button>
          <h1>Pickup</h1>
        </div>
      </header>

      {groups.length === 0 && suspended.length === 0 ? (
        <p className="empty-hint">No open tasks.</p>
      ) : (
        <>
          {hot.length > 0 && (
            <section className="schematic-block">
              <h2 className="schematic-heading hot">Hot</h2>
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
                <p className="empty-hint">No other open projects.</p>
              ) : null}
            </section>
          ) : null}
          {suspended.length > 0 ? (
            <section className="schematic-block">
              <h2 className="schematic-heading suspended">Suspended</h2>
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
            <div className="schematic-reorder" role="group" aria-label="Reorder Hot project">
              <button
                type="button"
                className="ghost schematic-move"
                onClick={() => reorder.onMove('up')}
                disabled={!reorder.canUp}
                title="Move up"
                aria-label="Move Hot project up"
              >
                ↑
              </button>
              <button
                type="button"
                className="ghost schematic-move"
                onClick={() => reorder.onMove('down')}
                disabled={!reorder.canDown}
                title="Move down"
                aria-label="Move Hot project down"
              >
                ↓
              </button>
            </div>
          ) : null}
          <button
            type="button"
            className={`ghost hot-toggle ${group.project.hot ? 'on' : ''}`}
            onClick={onToggleHot}
            title={group.project.hot ? 'Unmark Hot' : 'Mark Hot'}
            aria-pressed={group.project.hot}
          >
            Hot
          </button>
        </div>
      </header>
      {group.sections.length === 0 ? (
        <p className="muted small">No open items</p>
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
          <IconPlus className="kind-icon" />
          New Tema
        </button>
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
                priority={item.priority}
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
              <IconPlus className="kind-icon" />
              New item
            </button>
          </li>
        ) : null}
      </ul>
    </div>
  )
}
