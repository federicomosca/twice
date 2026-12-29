import { useApp } from '../../app/AppContext'
import { type ArchivedProjectRow, listArchivedProjects, setProjectArchived } from '../../db/projects'
import { sumTrackedMsForProject } from '../../db/timeAndActivity'
import { IconClock, IconProject } from '../common/KindIcons'
import { PaneBackNav } from '../common/PaneBackNav'
import { tr } from '../../lib/i18n/tr'
import { PageHelp } from '../common/PageHelp'
import { formatTrackedDuration } from '../../lib/duration'

export function ArchiveView() {
  const { open, refresh, flash } = useApp()
  const projects = listArchivedProjects()

  const restore = (id: string) => {
    setProjectArchived(id, false)
    refresh()
    flash(tr('Project restored'))
  }

  // Same layout as the Projects page: grouped by account, in incoming order.
  const groups = new Map<string, ArchivedProjectRow[]>()
  for (const project of projects) {
    const key = project.account_name ?? ''
    groups.set(key, [...(groups.get(key) ?? []), project])
  }

  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Archive')}
            kindIcon={<IconProject className="kind-icon" />}
            fallback={{ kind: 'schematic' }}
          />
          <div className="page-title">
            <h1>{tr('Archive')}</h1>
            <PageHelp page="archive" />
          </div>
        </div>
      </header>

      {projects.length === 0 ? (
        <p className="empty-hint">{tr('No archived projects.')}</p>
      ) : (
        <div className="list-groups">
          {[...groups].map(([account, rows]) => (
            <section key={account}>
              <h2 className="list-group-title">
                {account || tr('No account')}
              </h2>
              <ul className="list-rows indented">
                {rows.map((project) => (
                  <li key={project.id} className="list-row">
                    <button
                      type="button"
                      className="list-row-open"
                      onClick={() => open({ kind: 'project', id: project.id })}
                    >
                      <IconProject className="kind-icon" />
                      <span className="list-row-name">{project.name}</span>
                      {project.hot ? <span className="hot-tag">{tr('HOT')}</span> : null}
                    </button>
                    <span className="list-row-time muted small">
                      {formatTrackedDuration(sumTrackedMsForProject(project.id))}
                      <IconClock className="kind-icon" />
                    </span>
                    <button
                      type="button"
                      className="ghost archive-restore-btn"
                      onClick={() => restore(project.id)}
                    >
                      {tr('Restore')}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
