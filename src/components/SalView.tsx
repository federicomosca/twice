import { useMemo } from 'react'
import {
  getLatestTemaForProject,
  getProject,
  listSalEntries,
  listSals,
  setProjectHot,
  setProjectOnline,
  syncSalEntries,
  updateSalEntry,
} from '../db/queries'
import type { Sal, SalEntry, TreeAccount } from '../db/types'
import { formatDate } from '../lib/formatDate'
import { getWorkspaceEntityConfig } from '../db/queries'
import { projectConfigFromProject } from '../lib/projectConfig'
import { salPhaseAvailable, salPhaseLabel, type SalPhase } from '../lib/salPhase'
import { NotesEditor } from './NotesEditor'
import { PaneBackNav } from './PaneBackNav'
import {
  IconGlobe,
  IconHotFlame,
  IconTimeline,
  IconTrash,
} from './KindIcons'

type ListProps = {
  onOpen: (id: string) => void
  onOpenToday: () => void
  onBack: () => void
  onDelete: (sal: Sal) => void
  tick: number
}

export function SalListView({
  onOpen,
  onOpenToday,
  onBack,
  onDelete,
  tick,
}: ListProps) {
  const sals = useMemo(() => listSals(), [tick])
  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <button type="button" className="linkish" onClick={onBack}>
            ← Home
          </button>
          <h1>SAL history</h1>
          <p className="muted small">Past status snapshots — one per day.</p>
        </div>
        <button type="button" onClick={onOpenToday}>
          Today’s SAL
        </button>
      </header>
      {sals.length === 0 ? (
        <p className="empty-hint">No SAL yet. Press Alt+S or Today’s SAL.</p>
      ) : (
        <ul className="moc-items flat sal-history-list">
          {sals.map((s) => (
            <li key={s.id} className="sal-history-row">
              <button
                type="button"
                className="sal-history-open"
                onClick={() => onOpen(s.id)}
              >
                {s.title}
              </button>
              <button
                type="button"
                className="ghost danger icon-action sal-history-delete"
                title="Delete SAL"
                aria-label={`Delete ${s.title}`}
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
              title={project?.online ? 'Mark offline' : 'Mark online'}
              aria-label={project?.online ? 'Mark offline' : 'Mark online'}
              aria-pressed={Boolean(project?.online)}
              onClick={() => {
                setProjectOnline(entry.project_id, !project?.online)
                onChanged()
              }}
            >
              <IconGlobe className="kind-icon sal-online-globe" />
            </button>
            <button
              type="button"
              className={`sal-hot-toggle ${entry.hot ? 'on' : ''}`}
              title={entry.hot ? 'Unmark Hot' : 'Mark Hot'}
              aria-label={entry.hot ? 'Unmark Hot' : 'Mark Hot'}
              aria-pressed={entry.hot}
              onClick={() => {
                setProjectHot(entry.project_id, !entry.hot)
                onChanged()
              }}
            >
              <IconHotFlame className="kind-icon sal-hot-flame" />
            </button>
          </div>
        </header>

        {project &&
        projectConfigFromProject(project).sal_phases ? (
          <div className="sal-tile-flags" role="group" aria-label="Phase">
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
          <span className="muted small">Notes</span>
          <NotesEditor
            value={entry.notes}
            rows={3}
            placeholder="Status notes…"
            aria-label={`${title} notes`}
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
            >
              Latest Tema: {latest.title}
            </button>
          ) : (
            <span className="muted small">No tema yet</span>
          )}
        </div>
      </article>
    )
  }

  return (
    <div className="pane sal-pane">
      <div className="sal-editor-top">
        <PaneBackNav kind="SAL" backLabel={backLabel} onBack={onBack} />
        <div className="pane-actions sal-editor-actions">
          {onOpenHistory ? (
            <button
              type="button"
              className="ghost sal-history-btn"
              title="SAL history"
              aria-label="SAL history"
              onClick={onOpenHistory}
            >
              <IconTimeline className="kind-icon" />
            </button>
          ) : null}
          {onDelete ? (
            <button
              type="button"
              className="ghost danger icon-action"
              title="Delete SAL"
              aria-label="Delete SAL"
              onClick={onDelete}
            >
              <IconTrash className="kind-icon" />
            </button>
          ) : null}
        </div>
      </div>
      <h1 className="sal-day-title">{sal.title}</h1>
      <p className="muted small">Day {formatDate(sal.day)}</p>

      <div className="sal-tiles">
        {hotEntries.length > 0 ? (
          <section className="sal-tile-group sal-tile-group-hot">
            <h2 className="sal-group-heading hot">
              <IconHotFlame className="kind-icon" />
              Hot
            </h2>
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
