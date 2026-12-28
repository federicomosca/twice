import { formatTrackedDuration, sumTrackedMsForProject } from '../db/timeAndActivity'
import { useI18n } from '../hooks/useI18n'
import {
  IconPlus,
  IconProject,
  IconProjects,
  IconClock,
} from './KindIcons'
import { PaneBackNav } from './PaneBackNav'
import { tr } from '../lib/i18n/tr'
import { PageHelp } from './PageHelp'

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
  /** Open the Accounts page; absent when the vault has no Accounts. */
  onOpenAccounts?: () => void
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
  onOpenAccounts,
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
            kind={t('nav.projects')}
            kindIcon={<IconProjects className="kind-icon" />}
            backLabel={backLabel}
            onBack={onBack}
          />
          <div className="page-title">
            <h1>{t('nav.projects')}</h1>
            <PageHelp page="projects" />
          </div>
        </div>
        <div className="pane-actions">
          {onOpenAccounts ? (
            <button type="button" onClick={onOpenAccounts}>
              {t('nav.accounts')}
            </button>
          ) : null}
        </div>
      </header>

      <div className="list-actions">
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
              <ul className={`list-rows ${showAccounts ? 'indented' : ''}`}>
                {group.rows.map((project) => (
                  <li key={project.id} className="list-row">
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
