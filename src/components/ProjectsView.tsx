import { formatTrackedDuration, sumTrackedMsForProject } from '../db/timeAndActivity'
import { useI18n } from '../hooks/useI18n'
import {
  IconManual,
  IconPlus,
  IconProject,
  IconPortfolio,
  IconClock,
} from './KindIcons'
import { PaneBackNav } from './PaneBackNav'
import { tr } from '../lib/i18n/tr'
import { PageHelp } from './PageHelp'
import { ViewSwitch } from './ViewSwitch'
import type { ProjectsView } from '../lib/projectsViewPref'

export type ProjectListRow = {
  id: string
  name: string
  hot: boolean
  accountName: string | null
}

type ListProps = {
  projects: ProjectListRow[]
  onBack: () => void
  backLabel?: string
  onOpen: (projectId: string) => void
  onCreate: () => void
  onOpenManual: (projectId: string) => void
  /** Switch to the Accounts view; absent when the vault has no Accounts. */
  onSwitchView?: (view: ProjectsView) => void
  /** When Accounts are enabled, group projects under their account. */
  showAccounts?: boolean
  showTimeTrackingUi?: boolean
}

/**
 * Browse-all Projects list — analogous to AccountsListView.
 * Always reachable from core nav (independent of Accounts on/off).
 */
export function ProjectsListView({
  projects,
  onBack,
  backLabel = tr('Pickup'),
  onOpen,
  onCreate,
  onOpenManual,
  onSwitchView,
  showAccounts = true,
  showTimeTrackingUi = true,
}: ListProps) {
  const { t } = useI18n()

  // Group by account, keeping the incoming order (accounts by first project).
  const groups: Array<{
    key: string
    name: string | null
    rows: ProjectListRow[]
  }> = []
  for (const project of projects) {
    const key = showAccounts ? (project.accountName ?? '') : 'all'
    let group = groups.find((g) => g.key === key)
    if (!group) {
      group = {
        key,
        name: showAccounts ? project.accountName : null,
        rows: [],
      }
      groups.push(group)
    }
    group.rows.push(project)
  }

  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={t('nav.portfolio')}
            kindIcon={<IconPortfolio className="kind-icon" />}
            backLabel={backLabel}
            onBack={onBack}
          />
          <div className="page-title">
            <h1>{t('nav.portfolio')}</h1>
            <PageHelp page="projects" />
            {onSwitchView ? <ViewSwitch view="projects" onSwitch={onSwitchView} /> : null}
          </div>
        </div>
      </header>

      <div className="list-actions roomy">
        <button type="button" className="ghost add-action" onClick={onCreate}>
          <IconPlus className="kind-icon" />
          {t('project.add')}
        </button>
      </div>

      {projects.length === 0 ? (
        <p className="empty-hint">{t('projects.empty')}</p>
      ) : (
        <div className="list-groups">
          {groups.map((group) => (
            <section key={group.key}>
              {showAccounts ? (
                <h2 className="list-group-title">
                  {group.name ?? t('projects.noAccount')}
                </h2>
              ) : null}
              <ul className={`list-rows with-side ${showAccounts ? 'indented' : ''}`}>
                {group.rows.map((project) => (
                  <li key={project.id} className="project-line">
                    <div className="list-row">
                      <button
                        type="button"
                        className="list-row-open"
                        onClick={() => onOpen(project.id)}
                      >
                        <IconProject className="kind-icon" />
                        <span className="list-row-name">{project.name}</span>
                        {project.hot ? <span className="hot-tag">{tr('HOT')}</span> : null}
                      </button>
                      {showTimeTrackingUi ? (
                        <span className="list-row-time muted small">
                          {formatTrackedDuration(sumTrackedMsForProject(project.id))}
                          <IconClock className="kind-icon" />
                        </span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      className="ghost row-manual"
                      title={tr('Knowledge')}
                      aria-label={`${tr('Knowledge')} · ${project.name}`}
                      onClick={() => onOpenManual(project.id)}
                    >
                      <IconManual className="kind-icon" />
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
