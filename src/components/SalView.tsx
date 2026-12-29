import { useMemo } from 'react'
import { listSalEntries, listSals, syncSalEntries, updateSalEntry } from '../db/progress'
import { getProject, setProjectHot, setProjectOnline } from '../db/projects'
import { getLatestTemaForProject } from '../db/topics'
import type { Sal, SalEntry, TreeAccount } from '../db/types'
import { salTitle } from '../lib/salTitle'
import { getWorkspaceEntityConfig } from '../db/vaultConfig'
import { getProjectConfig } from '../db/vaultConfig'
import { salPhaseAvailable, salPhaseLabel, type SalPhase } from '../lib/salPhase'
import { NotesEditor } from './NotesEditor'
import { PaneBackNav } from './PaneBackNav'
import { shortcutLabel } from '../lib/shortcutPref'
import {
  IconTimeline,
  IconTrash,
} from './KindIcons'
import { tr } from '../lib/i18n/tr'
import { PageHelp } from './PageHelp'

type ListProps = {
  onOpen: (id: string) => void
  onOpenToday: () => void
  onBack: () => void
  backLabel?: string
  onDelete: (sal: Sal) => void
  tick: number
}

export function SalListView({
  onOpen,
  onOpenToday,
  onBack,
  backLabel = tr('Home'),
  onDelete,
  tick,
}: ListProps) {
  const sals = useMemo(() => listSals(), [tick])
  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav backLabel={backLabel} onBack={onBack} />
          <div className="page-title">
            <h1>{tr('Progress history')}</h1>
            <PageHelp page="progress" />
          </div>
        </div>
        <button type="button" onClick={onOpenToday}>{tr('Today’s Progress')}</button>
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
                onClick={() => onOpen(s.id)}
              >
                {salTitle(s)}
              </button>
              <button
                type="button"
                className="ghost danger icon-action sal-history-delete"
                title={tr('Delete Progress')}
                aria-label={tr('Delete {0}', salTitle(s))}
                onClick={() => onDelete(s)}
              >
                <IconTrash className="kind-icon" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const PHASE_FLAGS: Array<{
  key: SalPhase
}> = [
  { key: 'think' },
  { key: 'developments' },
  { key: 'uat' },
  { key: 'in_production' },
]

type EditorProps = {
  sal: Sal
  tree: TreeAccount[]
  tick: number
  onBack: () => void
  backLabel?: string
  onOpenHistory?: () => void
  onDelete?: () => void
  onOpenTema: (id: string) => void
  onOpenProject: (id: string) => void
  onChanged: () => void
}

export function SalEditorView({
  sal,
  tree,
  tick,
  onBack,
  backLabel = 'Home',
  onOpenHistory,
  onDelete,
  onOpenTema,
  onOpenProject,
  onChanged,
}: EditorProps) {
  const entries = useMemo(() => {
    syncSalEntries(sal.id)
    return listSalEntries(sal.id)
  }, [sal.id, tick, tree])

  const hotEntries = useMemo(
    () => entries.filter((entry) => entry.hot),
    [entries],
  )
  const otherEntries = useMemo(
    () => entries.filter((entry) => !entry.hot),
    [entries],
  )

  const accountByProject = useMemo(() => {
    const map = new Map<string, { name: string; color: string }>()
    for (const a of tree) {
      for (const p of a.projects) {
        map.set(p.id, { name: a.name, color: a.color })
      }
    }
    return map
  }, [tree])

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
            onClick={() => onOpenProject(entry.project_id)}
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
                onChanged()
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
                onChanged()
              }}
            >{tr('HOT')}</button>
          </div>
        </header>

        {project &&
        getProjectConfig(project).sal_phases ? (
          <div className="sal-tile-flags" role="group" aria-label={tr('Phase')}>
            {PHASE_FLAGS.filter((f) =>
              salPhaseAvailable(f.key, stageLabels, entry[f.key]),
            ).map((f) => (
              <label key={f.key} className="check sal-flag">
                <input
                  type="radio"
                  name={`sal-phase-${entry.id}`}
                  checked={entry[f.key]}
                  onChange={() => {
                    updateSalEntry(entry.id, {
                      think: f.key === 'think',
                      developments: f.key === 'developments',
                      uat: f.key === 'uat',
                      in_production: f.key === 'in_production',
                    })
                    onChanged()
                  }}
                  onClick={(e) => {
                    // Allow clearing the phase by clicking the active radio again.
                    if (entry[f.key]) {
                      e.preventDefault()
                      updateSalEntry(entry.id, {
                        think: false,
                        developments: false,
                        uat: false,
                        in_production: false,
                      })
                      onChanged()
                    }
                  }}
                />
                <strong>{salPhaseLabel(f.key, stageLabels)}</strong>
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
              onChanged()
            }}
          />
        </label>

        <div className="sal-tile-meta">
          {latest ? (
            <button
              type="button"
              className="ghost tiny-label"
              onClick={() => onOpenTema(latest.id)}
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
        <PaneBackNav backLabel={backLabel} onBack={onBack} />
        <div className="pane-actions sal-editor-actions">
          {onOpenHistory ? (
            <button
              type="button"
              className="ghost sal-history-btn"
              title={tr('Progress history')}
              aria-label={tr('Progress history')}
              onClick={onOpenHistory}
            >
              <IconTimeline className="kind-icon" />
            </button>
          ) : null}
          {onDelete ? (
            <button
              type="button"
              className="ghost danger icon-action"
              title={tr('Delete Progress')}
              aria-label={tr('Delete Progress')}
              onClick={onDelete}
            >
              <IconTrash className="kind-icon" />
            </button>
          ) : null}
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
