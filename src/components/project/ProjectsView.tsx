import { useApp } from '../../app/AppContext'
import { sumTrackedMsForProject } from '../../db/timeAndActivity'
import {
  IconKnowledge,
  IconPlus,
  IconProject,
  IconPortfolio,
  IconClock,
} from '../common/KindIcons'
import { PaneBackNav } from '../common/PaneBackNav'
import { tr } from '../../lib/i18n/tr'
import { PageHelp } from '../common/PageHelp'
import { ViewSwitch } from '../common/ViewSwitch'
import { formatTrackedDuration } from '../../lib/duration'
import { compareProjects } from '../../lib/sort'

/** Every project that is not archived, by account. */
export function ProjectsListView() {
  const { tree, open } = useApp()
  // The accounts follow the order of their first project.
  const groups = [
    ...tree.accounts.map((account) => ({ id: account.id, name: account.name, projects: account.projects })),
    { id: '', name: tr('No account'), projects: tree.unassigned },
  ]
    .filter((group) => group.projects.length > 0)
    .map((group) => ({ ...group, projects: [...group.projects].sort(compareProjects) }))
    .sort((a, b) => compareProjects(a.projects[0], b.projects[0]))

  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Portfolio')}
            kindIcon={<IconPortfolio className="kind-icon" />}
            fallback={{ kind: 'pickup' }}
          />
          <div className="page-title">
            <h1>{tr('Portfolio')}</h1>
            <PageHelp page="projects" />
            <ViewSwitch view="projects" />
          </div>
        </div>
      </header>

      <div className="list-actions roomy">
        <button type="button" className="ghost add-action" onClick={() => open({ kind: 'new-project' })}>
          <IconPlus className="kind-icon" />
          {tr('Project')}
        </button>
      </div>

      {groups.length === 0 ? (
        <p className="empty-hint">{tr('No projects yet. Create one with + Project.')}</p>
      ) : (
        <div className="list-groups">
          {groups.map((group) => (
            <section key={group.id}>
              <h2 className="list-group-title">{group.name}</h2>
              <ul className="list-rows with-side indented">
                {group.projects.map((project) => (
                  <li key={project.id} className="project-line">
                    <div className="list-row">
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
                    </div>
                    <button
                      type="button"
                      className="ghost row-knowledge"
                      title={tr('Knowledge')}
                      aria-label={`${tr('Knowledge')} · ${project.name}`}
                      onClick={() => open({ kind: 'knowledge', id: project.id })}
                    >
                      <IconKnowledge className="kind-icon" />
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
