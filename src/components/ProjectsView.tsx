import type { CSSProperties } from 'react'
import { formatTrackedDuration, sumTrackedMsForProject } from '../db/timeAndActivity'
import { useI18n } from '../hooks/useI18n'
import {
  IconAccount,
  IconHotFlame,
  IconPlus,
  IconProject,
  IconProjects,
  IconTimeline,
} from './KindIcons'
import { PaneBackNav } from './PaneBackNav'

export type ProjectListRow = {
  id: string
  name: string
  hot: boolean
  accountName: string | null
  accountColor: string | null
  /** Number of Temi (shown on the row when present). */
  temiCount?: number
}

type ListProps = {
  projects: ProjectListRow[]
  onBack: () => void
  backLabel?: string
  onOpen: (projectId: string) => void
  onCreate: () => void
  /** When Accounts are enabled, show account name under each project. */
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
  backLabel = 'Pickup',
  onOpen,
  onCreate,
  showAccounts = true,
  showTimeTrackingUi = true,
}: ListProps) {
  const { t } = useI18n()

  // Group by account, keeping the incoming order (accounts by first project).
  const groups: Array<{
    key: string
    name: string | null
    color: string | null
    rows: ProjectListRow[]
  }> = []
  for (const project of projects) {
    const key = showAccounts ? (project.accountName ?? '') : 'all'
    let group = groups.find((g) => g.key === key)
    if (!group) {
      group = {
        key,
        name: showAccounts ? project.accountName : null,
        color: showAccounts ? project.accountColor : null,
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
          <h1>{t('nav.projects')}</h1>
        </div>
        <div className="pane-actions">
          <button type="button" className="add-action" onClick={onCreate}>
            <IconPlus className="kind-icon" />
            {t('project.add')}
          </button>
        </div>
      </header>

      {projects.length === 0 ? (
        <p className="empty-hint">{t('projects.empty')}</p>
      ) : (
        <div className="prj-groups">
          {groups.map((group) => (
            <section
              key={group.key}
              className="prj-group"
              style={
                group.color ? ({ ['--c']: group.color } as CSSProperties) : undefined
              }
            >
              {showAccounts ? (
                <header className="prj-group-head">
                  <span className="acc-badge small">
                    <IconAccount className="kind-icon" />
                  </span>
                  <h2>{group.name ?? t('projects.noAccount')}</h2>
                  <span className="muted small">
                    {group.rows.length}{' '}
                    {group.rows.length === 1 ? 'project' : 'projects'}
                  </span>
                </header>
              ) : null}
              <ul className="prj-rows">
                {group.rows.map((project) => (
                  <li key={project.id}>
                    <button
                      type="button"
                      className="prj-row"
                      onClick={() => onOpen(project.id)}
                    >
                      {project.hot ? (
                        <span className="prj-row-icon hot" title="Hot">
                          <IconHotFlame className="kind-icon" title="Hot" />
                        </span>
                      ) : (
                        <span className="prj-row-icon">
                          <IconProject className="kind-icon" />
                        </span>
                      )}
                      <span className="prj-row-name">{project.name}</span>
                      {project.temiCount != null ? (
                        <span className="prj-row-stat muted small">
                          {project.temiCount}{' '}
                          {project.temiCount === 1 ? 'Tema' : 'Temi'}
                        </span>
                      ) : null}
                      {showTimeTrackingUi ? (
                        <span className="prj-row-stat prj-row-time muted small">
                          <IconTimeline className="kind-icon" />
                          {formatTrackedDuration(sumTrackedMsForProject(project.id))}
                        </span>
                      ) : null}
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
