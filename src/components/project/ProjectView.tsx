import type { CSSProperties } from 'react'
import { useApp } from '../../app/AppContext'
import { getAccount } from '../../db/accounts'
import {
  countProjectChildren,
  deleteProject,
  moveProject,
  setProjectArchived,
  setProjectHot,
  updateProject,
} from '../../db/projects'
import { sumTrackedMsForProject } from '../../db/timeAndActivity'
import type { NavSelection, Project } from '../../db/types'
import { getProjectConfig } from '../../db/vaultConfig'
import { formatTrackedDuration } from '../../lib/duration'
import { formatDateTime } from '../../lib/formatDate'
import { plural } from '../../lib/i18n/plural'
import { tr } from '../../lib/i18n/tr'
import { BookLinks } from '../fields/BookLinks'
import { DeleteButton } from '../common/DeleteButton'
import { DocumentsSection } from '../fields/DocumentsSection'
import { EntityLinksSection } from '../fields/EntityLinksSection'
import { IconArchive, IconClock, IconKnowledge, IconProject } from '../common/KindIcons'
import { NotesField } from '../fields/NotesField'
import { PaneBackNav } from '../common/PaneBackNav'
import { ProjectFeatures } from './ProjectFeatures'
import { ProjectItems } from './ProjectItems'
import { PropRow } from '../fields/PropRow'
import { TitleInput } from '../common/TitleInput'

/** The page of a project. */
export function ProjectView({ project }: { project: Project }) {
  const { tree, open, replace, refresh, flash, askDelete } = useApp()
  const account = project.account_id ? getAccount(project.account_id) : null
  const parent: NavSelection = account
    ? { kind: 'account', id: account.id }
    : { kind: 'projects' }
  const config = getProjectConfig(project)

  const update = (patch: Parameters<typeof updateProject>[1]) => {
    updateProject(project.id, patch)
    refresh()
  }
  const archive = (archived: boolean) => {
    setProjectArchived(project.id, archived)
    refresh()
    flash(archived ? tr('Project archived') : tr('Project restored'))
    if (archived) replace({ kind: 'archive' })
  }
  const askToDelete = () => {
    const { topics, items } = countProjectChildren(project.id)
    askDelete({
      title: tr('Delete project “{0}”?', project.name),
      message: tr('This permanently removes the project and {0} and {1}.', plural(topics, 'topic', 'topics'), plural(items, 'Item', 'Items')),
      run: () => deleteProject(project.id),
      done: tr('Project deleted'),
      after: parent,
    })
  }

  const hotLabel = project.hot ? tr('Unmark HOT') : tr('Mark HOT')
  return (
    <div
      className="pane project-pane"
      style={account?.color ? ({ '--c': account.color } as CSSProperties) : undefined}
    >
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Project')}
            help="project"
            kindIcon={<IconProject className="kind-icon" />}
            fallback={parent}
            crumbs={account ? [{ label: account.name, page: parent }] : []}
          />
          <TitleInput
            value={project.name}
            aria-label={tr('Project name')}
            onChange={(name) => update({ name })}
          />
        </div>
        <div className="pane-actions">
          <button
            type="button"
            className={`ghost hot-toggle ${project.hot ? 'on' : ''}`}
            title={hotLabel}
            aria-label={hotLabel}
            aria-pressed={project.hot}
            onClick={() => {
              setProjectHot(project.id, !project.hot)
              refresh()
              flash(project.hot ? tr('Unmarked Hot') : tr('Marked Hot'))
            }}
          >{tr('HOT')}</button>
          {project.archived ? (
            <button type="button" className="ghost" onClick={() => archive(false)}>
              {tr('Unarchive')}
            </button>
          ) : (
            <button
              type="button"
              className="ghost icon-action"
              title={tr('Archive')}
              aria-label={tr('Archive')}
              onClick={() => archive(true)}
            >
              <IconArchive className="kind-icon" />
            </button>
          )}
          <DeleteButton onClick={askToDelete} />
        </div>
      </header>

      <div className="tracked-row">
        <div className="project-tracked" title={tr('Tracked time')}>
          <IconClock className="kind-icon" />
          <span className="tracked-total" aria-label={tr('Tracked time')}>
            {formatTrackedDuration(sumTrackedMsForProject(project.id))}
          </span>
        </div>
        <BookLinks about={{ kind: 'project', id: project.id }} />
        <button
          type="button"
          className="knowledge-open"
          onClick={() => open({ kind: 'knowledge', id: project.id })}
        >
          <IconKnowledge className="kind-icon" />{tr('Knowledge')}</button>
      </div>

      <section className="props" aria-label={tr('Properties')}>
        <div className="props-head">
          <span>{tr('Properties')}</span>
        </div>
        <PropRow name={tr('account')} label={tr('Account')} className="project-field-row">
          <select
            value={project.account_id ?? ''}
            aria-label={tr('Project account')}
            onChange={(e) => {
              moveProject(project.id, e.target.value || null)
              refresh()
              flash(e.target.value ? tr('Account updated') : tr('Account cleared'))
            }}
          >
            <option value="">{tr('— None —')}</option>
            {tree.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </PropRow>
        <PropRow name={tr('start')} label={tr('Start')} className="project-field-row">
          <input
            type="date"
            aria-label={tr('Start')}
            value={project.start_date?.slice(0, 10) ?? ''}
            onChange={(e) => update({ start_date: e.target.value || null })}
          />
        </PropRow>
      </section>

      <ProjectItems projectId={project.id} />
      <NotesField
        value={project.summary}
        label={tr('Project notes')}
        onChange={(summary) => update({ summary })}
      />

      <div className="topic-foot">
        <ProjectFeatures projectId={project.id} config={config} />
        <p className="page-timestamps">
          <span>{tr('created ')}{formatDateTime(project.created_at)}</span>
        </p>
      </div>
      <EntityLinksSection
        owner={{ kind: 'project', id: project.id }}
        kinds={[
          ...(config.project_urls ? ['url' as const] : []),
          ...(config.project_local_paths ? ['path' as const] : []),
        ]}
      />
      {config.project_documents ? (
        <DocumentsSection place={{ kind: 'project', id: project.id }} />
      ) : null}
    </div>
  )
}
