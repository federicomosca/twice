import { useApp } from '../../app/AppContext'
import { listArchivedProjects, updateProject } from '../../db/projects'
import { trackedMs } from '../../db/time'
import { IconClock, IconProject } from '../common/KindIcons'
import { tr } from '../../lib/i18n/tr'
import { formatTrackedDuration } from '../../lib/duration'
import { PageHeader } from '../common/PageHeader'

export function ArchiveView() {
  const { open, refresh, flash } = useApp()
  const projects = listArchivedProjects()

  const restore = (id: string) => {
    updateProject(id, { archived: false })
    refresh()
    flash(tr('Project restored'))
  }

  // Same layout as the Projects page: grouped by account, in incoming order.
  const groups = Map.groupBy(projects, (project) => project.account_name)

  return (
    <div className="pane">
      <PageHeader
        title={tr('Archive')}
        help="archive"
        kind={tr('Archive')}
        kindIcon={<IconProject className="kind-icon" />}
        fallback={{ kind: 'pickup' }}
      />

      {projects.length === 0 ? (
        <p className="empty-hint">{tr('No archived projects.')}</p>
      ) : (
        <div className="list-groups">
          {[...groups].map(([account, rows]) => (
            <section key={account ?? ''}>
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
                      <span className="list-row-name one-line">{project.name}</span>
                      {project.hot ? <span className="hot-tag">{tr('HOT')}</span> : null}
                    </button>
                    <span className="list-row-time muted small">
                      {formatTrackedDuration(trackedMs({ kind: 'project', id: project.id }))}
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
