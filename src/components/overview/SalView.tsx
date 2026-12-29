import { useMemo } from 'react'
import { type Deletion, useApp } from '../../app/AppContext'
import { deleteSal, listSalEntries, listSals, syncSalEntries, updateSalEntry } from '../../db/progress'
import { getProject, setProjectHot, setProjectOnline } from '../../db/projects'
import { getLatestTemaForProject } from '../../db/topics'
import type { Sal, SalEntry } from '../../db/types'
import { salTitle } from '../../lib/salTitle'
import { getProjectConfig, getWorkspaceEntityConfig } from '../../db/vaultConfig'
import { salPhaseAvailable, salPhaseLabel, type SalPhase } from '../../lib/salPhase'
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
const deletionOf = (sal: Sal): Deletion => ({
  title: tr('Delete Progress'),
  message: tr('Delete “{0}”? Project tiles and notes for that day will be removed.', salTitle(sal)),
  run: () => deleteSal(sal.id),
  done: tr('Progress deleted'),
  after: { kind: 'sals' },
})

export function SalListView() {
  const { open, openTodaySal, askDelete } = useApp()
  const sals = listSals()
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
        <button type="button" onClick={openTodaySal}>{tr('Today’s Progress')}</button>
      </header>
      {sals.length === 0 ? (
        <p className="empty-hint">{tr('No Progress yet. Press ')}{shortcutLabel('sal')}{tr(' or Today’s Progress.')}</p>
      ) : (
        <ul className="moc-items flat sal-history-list">
          {sals.map((s) => (
            <li key={s.id} className="sal-history-row">
              <button
                type="button"
                className="sal-history-open"
                onClick={() => open({ kind: 'sal', id: s.id })}
              >
                {salTitle(s)}
              </button>
              <DeleteButton
                className="sal-history-delete"
                title={tr('Delete Progress')}
                label={tr('Delete {0}', salTitle(s))}
                onClick={() => askDelete(deletionOf(s))}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const PHASES: SalPhase[] = ['think', 'developments', 'uat', 'in_production']

export function SalEditorView({ sal }: { sal: Sal }) {
  const { tree, tick, open, refresh, askDelete } = useApp()
  const entries = useMemo(() => {
    syncSalEntries(sal.id)
    return listSalEntries(sal.id)
  }, [sal.id, tick])
  const hotEntries = entries.filter((entry) => entry.hot)
  const otherEntries = entries.filter((entry) => !entry.hot)
  const accountByProject = new Map(
    tree.flatMap((account) => account.projects.map((project) => [project.id, account] as const)),
  )

  const setPhase = (entry: SalEntry, chosen: SalPhase | null) => {
    updateSalEntry(entry.id, {
      think: chosen === 'think',
      developments: chosen === 'developments',
      uat: chosen === 'uat',
      in_production: chosen === 'in_production',
    })
    refresh()
  }

  const renderTile = (entry: SalEntry) => {
    const project = getProject(entry.project_id)
    const account = accountByProject.get(entry.project_id)
    const latest = getLatestTemaForProject(entry.project_id)
    const title = project
      ? `${account?.name ? `${account.name} - ` : ''}${project.name}`
      : entry.project_id
    const bannerColor = account?.color ?? entry.color
    const stageLabels = getWorkspaceEntityConfig().stages
    return (
      <article
        key={entry.id}
        className={`sal-tile ${entry.hot ? 'is-hot' : ''}`}
      >
        <header
          className="sal-tile-banner"
          style={{ background: bannerColor }}
        >
          <button
            type="button"
            className="sal-tile-title"
            onClick={() => open({ kind: 'project', id: entry.project_id })}
          >
            {title}
          </button>
          <div className="sal-tile-banner-actions">
            <button
              type="button"
              className={`sal-online-toggle ${project?.online ? 'on' : ''}`}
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
              className={`sal-hot-toggle ${entry.hot ? 'on' : ''}`}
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
        getProjectConfig(project).sal_phases ? (
          <div className="sal-tile-flags" role="group" aria-label={tr('Phase')}>
            {PHASES.filter((phase) =>
              salPhaseAvailable(phase, stageLabels, entry[phase]),
            ).map((phase) => (
              <label key={phase} className="check sal-flag">
                <input
                  type="radio"
                  name={`sal-phase-${entry.id}`}
                  checked={entry[phase]}
                  onChange={() => setPhase(entry, phase)}
                  onClick={(e) => {
                    // Clicking the current phase again clears it.
                    if (!entry[phase]) return
                    e.preventDefault()
                    setPhase(entry, null)
                  }}
                />
                <strong>{salPhaseLabel(phase, stageLabels)}</strong>
              </label>
            ))}
          </div>
        ) : null}

        <label className="sal-tile-notes">
          <span className="muted small">{tr('Notes')}</span>
          <NotesEditor
            key={entry.id}
            value={entry.notes}
            rows={3}
            aria-label={tr('{0} notes', title)}
            onChange={(notes) => {
              updateSalEntry(entry.id, { notes })
              refresh()
            }}
          />
        </label>

        <div className="sal-tile-meta">
          {latest ? (
            <button
              type="button"
              className="ghost tiny-label"
              onClick={() => open({ kind: 'tema', id: latest.id })}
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
    <div className="pane sal-pane">
      <div className="sal-editor-top">
        <PaneBackNav fallback={{ kind: 'schematic' }} />
        <div className="pane-actions sal-editor-actions">
          <button
            type="button"
            className="ghost sal-history-btn"
            title={tr('Progress history')}
            aria-label={tr('Progress history')}
            onClick={() => open({ kind: 'sals' })}
          >
            <IconTimeline className="kind-icon" />
          </button>
          <DeleteButton title={tr('Delete Progress')} onClick={() => askDelete(deletionOf(sal))} />
        </div>
      </div>
      <div className="page-title sal-day-title">
        <h1>{salTitle(sal)}</h1>
        <PageHelp page="progress" />
      </div>

      <div className="sal-tiles">
        {hotEntries.length > 0 ? (
          <section className="sal-tile-group sal-tile-group-hot">
            <div className="sal-tile-group-list">
              {hotEntries.map(renderTile)}
            </div>
          </section>
        ) : null}

        {otherEntries.length > 0 ? (
          <section
            className={`sal-tile-group sal-tile-group-other ${
              hotEntries.length > 0 ? 'has-hot-above' : ''
            }`}
          >
            <div className="sal-tile-group-list">
              {otherEntries.map(renderTile)}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  )
}
