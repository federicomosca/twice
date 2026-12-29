import { useMemo } from 'react'
import { type Deletion, useApp } from '../../app/AppContext'
import { deleteProgressReport, listProgressEntries, listProgressReports, syncProgressEntries, updateProgressEntry } from '../../db/progress'
import { getProject, setProjectHot, setProjectOnline } from '../../db/projects'
import { getLatestTopicForProject } from '../../db/topics'
import type { ProgressReport, ProgressEntry } from '../../db/types'
import { progressTitle } from '../../lib/progressTitle'
import { getProjectConfig, getVaultEntityConfig } from '../../db/vaultConfig'
import { progressPhaseAvailable, progressPhaseLabel, type ProgressPhase } from '../../lib/progressPhase'
import { DeleteButton } from '../common/DeleteButton'
import { NotesEditor } from '../notes/NotesEditor'
import { PaneBackNav } from '../common/PaneBackNav'
import { shortcutLabel } from '../../lib/shortcutPref'
import {
  IconTimeline,
  
} from '../common/KindIcons'
import { tr } from '../../lib/i18n/tr'
import { PageHelp } from '../common/PageHelp'

/** What to ask before deleting a Progress. */
const deletionOf = (report: ProgressReport): Deletion => ({
  title: tr('Delete Progress'),
  message: tr('Delete “{0}”? Project tiles and notes for that day will be removed.', progressTitle(report)),
  run: () => deleteProgressReport(report.id),
  done: tr('Progress deleted'),
  after: { kind: 'progress' },
})

export function ProgressListView() {
  const { open, openTodayProgress, askDelete } = useApp()
  const reports = listProgressReports()
  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav />
          <div className="page-title">
            <h1>{tr('Progress history')}</h1>
            <PageHelp page="progress" />
          </div>
        </div>
        <button type="button" onClick={openTodayProgress}>{tr('Today’s Progress')}</button>
      </header>
      {reports.length === 0 ? (
        <p className="empty-hint">{tr('No Progress yet. Press ')}{shortcutLabel('progress')}{tr(' or Today’s Progress.')}</p>
      ) : (
        <ul className="moc-items flat progress-history-list">
          {reports.map((s) => (
            <li key={s.id} className="progress-history-row">
              <button
                type="button"
                className="progress-history-open"
                onClick={() => open({ kind: 'progress-report', id: s.id })}
              >
                {progressTitle(s)}
              </button>
              <DeleteButton
                className="progress-history-delete"
                title={tr('Delete Progress')}
                label={tr('Delete {0}', progressTitle(s))}
                onClick={() => askDelete(deletionOf(s))}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const PHASES: ProgressPhase[] = ['think', 'developments', 'uat', 'in_production']

export function ProgressReportView({ report }: { report: ProgressReport }) {
  const { tree, tick, open, refresh, askDelete } = useApp()
  const entries = useMemo(() => {
    syncProgressEntries(report.id)
    return listProgressEntries(report.id)
  }, [report.id, tick])
  const hotEntries = entries.filter((entry) => entry.hot)
  const otherEntries = entries.filter((entry) => !entry.hot)
  const accountByProject = new Map(
    tree.flatMap((account) => account.projects.map((project) => [project.id, account] as const)),
  )

  const setPhase = (entry: ProgressEntry, chosen: ProgressPhase | null) => {
    updateProgressEntry(entry.id, {
      think: chosen === 'think',
      developments: chosen === 'developments',
      uat: chosen === 'uat',
      in_production: chosen === 'in_production',
    })
    refresh()
  }

  const renderTile = (entry: ProgressEntry) => {
    const project = getProject(entry.project_id)
    const account = accountByProject.get(entry.project_id)
    const latest = getLatestTopicForProject(entry.project_id)
    const title = project
      ? `${account?.name ? `${account.name} - ` : ''}${project.name}`
      : entry.project_id
    const bannerColor = account?.color ?? entry.color
    const stageLabels = getVaultEntityConfig().stages
    return (
      <article
        key={entry.id}
        className={`progress-tile ${entry.hot ? 'is-hot' : ''}`}
      >
        <header
          className="progress-tile-banner"
          style={{ background: bannerColor }}
        >
          <button
            type="button"
            className="progress-tile-title"
            onClick={() => open({ kind: 'project', id: entry.project_id })}
          >
            {title}
          </button>
          <div className="progress-tile-banner-actions">
            <button
              type="button"
              className={`progress-online-toggle ${project?.online ? 'on' : ''}`}
              title={project?.online ? tr('Mark offline') : tr('Mark online')}
              aria-label={project?.online ? tr('Mark offline') : tr('Mark online')}
              aria-pressed={Boolean(project?.online)}
              onClick={() => {
                setProjectOnline(entry.project_id, !project?.online)
                refresh()
              }}
            >
              {project?.online ? tr('ONLINE') : tr('OFFLINE')}
            </button>
            <button
              type="button"
              className={`progress-hot-toggle ${entry.hot ? 'on' : ''}`}
              title={entry.hot ? tr('Unmark HOT') : tr('Mark HOT')}
              aria-label={entry.hot ? tr('Unmark HOT') : tr('Mark HOT')}
              aria-pressed={entry.hot}
              onClick={() => {
                setProjectHot(entry.project_id, !entry.hot)
                refresh()
              }}
            >{tr('HOT')}</button>
          </div>
        </header>

        {project &&
        getProjectConfig(project).progress_phases ? (
          <div className="progress-tile-flags" role="group" aria-label={tr('Phase')}>
            {PHASES.filter((phase) =>
              progressPhaseAvailable(phase, stageLabels, entry[phase]),
            ).map((phase) => (
              <label key={phase} className="check progress-flag">
                <input
                  type="radio"
                  name={`progress-phase-${entry.id}`}
                  checked={entry[phase]}
                  onChange={() => setPhase(entry, phase)}
                  onClick={(e) => {
                    // Clicking the current phase again clears it.
                    if (!entry[phase]) return
                    e.preventDefault()
                    setPhase(entry, null)
                  }}
                />
                <strong>{progressPhaseLabel(phase, stageLabels)}</strong>
              </label>
            ))}
          </div>
        ) : null}

        <label className="progress-tile-notes">
          <span className="muted small">{tr('Notes')}</span>
          <NotesEditor
            key={entry.id}
            value={entry.notes}
            rows={3}
            aria-label={tr('{0} notes', title)}
            onChange={(notes) => {
              updateProgressEntry(entry.id, { notes })
              refresh()
            }}
          />
        </label>

        <div className="progress-tile-meta">
          {latest ? (
            <button
              type="button"
              className="ghost tiny-label"
              onClick={() => open({ kind: 'topic', id: latest.id })}
            >{tr('Latest Topic: ')}{latest.title}
            </button>
          ) : (
            <span className="muted small">{tr('No topic yet')}</span>
          )}
        </div>
      </article>
    )
  }

  return (
    <div className="pane progress-pane">
      <div className="progress-editor-top">
        <PaneBackNav fallback={{ kind: 'pickup' }} />
        <div className="pane-actions progress-editor-actions">
          <button
            type="button"
            className="ghost progress-history-btn"
            title={tr('Progress history')}
            aria-label={tr('Progress history')}
            onClick={() => open({ kind: 'progress' })}
          >
            <IconTimeline className="kind-icon" />
          </button>
          <DeleteButton title={tr('Delete Progress')} onClick={() => askDelete(deletionOf(report))} />
        </div>
      </div>
      <div className="page-title progress-day-title">
        <h1>{progressTitle(report)}</h1>
        <PageHelp page="progress" />
      </div>

      <div className="progress-tiles">
        {hotEntries.length > 0 ? (
          <section className="progress-tile-group progress-tile-group-hot">
            <div className="progress-tile-group-list">
              {hotEntries.map(renderTile)}
            </div>
          </section>
        ) : null}

        {otherEntries.length > 0 ? (
          <section
            className={`progress-tile-group progress-tile-group-other ${
              hotEntries.length > 0 ? 'has-hot-above' : ''
            }`}
          >
            <div className="progress-tile-group-list">
              {otherEntries.map(renderTile)}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  )
}
