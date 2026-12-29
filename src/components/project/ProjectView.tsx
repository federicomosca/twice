import type { CSSProperties } from 'react'
import { useApp } from '../../app/AppContext'
import { getAccount } from '../../db/accounts'
import { deleteProject } from '../../db/deletions'
import { countInProject, setProjectHot, updateProject, type ProjectPatch } from '../../db/projects'
import { trackedMs } from '../../db/time'
import type { NavSelection, Project } from '../../db/types'
import { formatTrackedDuration } from '../../lib/duration'
import { plural } from '../../lib/i18n/plural'
import { tr } from '../../lib/i18n/tr'
import { BookLinks } from '../fields/BookLinks'
import { DeleteButton } from '../common/DeleteButton'
import { IconArchive, IconClock, IconKnowledge, IconProject } from '../common/KindIcons'
import { NotesField } from '../fields/NotesField'
import { ProjectAccountButton } from './ProjectAccountButton'
import { ProjectItems } from './ProjectItems'
import { RecordDates, RecordSections } from '../fields/RecordFoot'
import { SectionSwitches } from '../fields/SectionSwitches'
import { RecordHeader } from '../common/PageHeader'

/** The page of a project. */
export function ProjectView({ project }: { project: Project }) {
  const { open, replace, refresh, flash, askDelete } = useApp()
  const account = project.account_id ? getAccount(project.account_id) : null
  const owner = { kind: 'project', id: project.id } as const
  const parent: NavSelection = account
    ? { kind: 'account', id: account.id }
    : { kind: 'projects' }

  const update = (patch: ProjectPatch) => {
    updateProject(project.id, patch)
    refresh()
  }
  const archive = (archived: boolean) => {
    update({ archived })
    flash(archived ? tr('Project archived') : tr('Project restored'))
    if (archived) replace({ kind: 'archive' })
  }
  const askToDelete = () => {
    const { topics, items } = countInProject(project.id)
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
      <RecordHeader
        title={project.name}
        titleLabel={tr('Project name')}
        onRename={(name) => update({ name })}
        kind={tr('Project')}
        help="project"
        kindIcon={<IconProject className="kind-icon" />}
        fallback={parent}
        crumbs={[account && { label: account.name, page: parent }]}
        actions={
          <>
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
            <ProjectAccountButton project={project} />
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
          </>
        }
      />

      <div className="tracked-row">
        <div className="project-tracked" title={tr('Tracked time')}>
          <IconClock className="kind-icon" />
          <span className="tracked-total" aria-label={tr('Tracked time')}>
            {formatTrackedDuration(trackedMs(owner))}
          </span>
        </div>
        <SectionSwitches owner={owner} />
      </div>
      <div className="state-row">
        <label className="state-strip date-strip">
          <span className="prop-key">{tr('start')}</span>
          <input
            type="date"
            value={project.start_date?.slice(0, 10) ?? ''}
            onChange={(e) => update({ start_date: e.target.value || null })}
          />
        </label>
        <BookLinks about={owner} />
        <button
          type="button"
          className="knowledge-open"
          onClick={() => open({ kind: 'knowledge', id: project.id })}
        >
          <IconKnowledge className="kind-icon" />{tr('Knowledge')}</button>
      </div>

      <RecordSections owner={owner} />
      <ProjectItems projectId={project.id} />
      <NotesField
        value={project.summary}
        label={tr('Project notes')}
        onChange={(summary) => update({ summary })}
      />

      <RecordDates record={project} />
    </div>
  )
}
