import type { CSSProperties } from 'react'
import type { Account, TreeProject } from '../db/types'
import {
  formatTrackedDuration,
  sumTrackedMsForAccount,
  sumTrackedMsForProject,
} from '../db/timeAndActivity'
import {
  IconAccount,
  IconPlus,
  IconProject,
  IconTrash,
} from './KindIcons'
import { NotesEditor } from './NotesEditor'
import { PaneBackNav } from './PaneBackNav'
import { TitleInput } from './TitleInput'

type Props = {
  account: Account
  projects: TreeProject[]
  onBack: () => void
  backLabel?: string
  onNameChange: (name: string) => void
  onNotesChange: (notes: string) => void
  onDelete?: () => void
  onOpenProject: (id: string) => void
  onCreateProject: () => void
  showTimeTrackingUi?: boolean
}

export function AccountView({
  account,
  projects,
  onBack,
  backLabel = 'Accounts',
  onNameChange,
  onNotesChange,
  onDelete,
  onOpenProject,
  onCreateProject,
  showTimeTrackingUi = true,
}: Props) {
  return (
    <div
      className="pane account-pane"
      style={
        {
          ['--account-color']: account.color,
        } as CSSProperties
      }
    >
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind="Account"
            kindIcon={<IconAccount className="kind-icon" />}
            backLabel={backLabel}
            onBack={onBack}
          />
          <TitleInput
            value={account.name}
            aria-label="Account name"
            onChange={onNameChange}
          />
        </div>
        <div className="pane-actions">
          {onDelete ? (
            <button
              type="button"
              className="ghost danger icon-action"
              title="Delete"
              aria-label="Delete"
              onClick={onDelete}
            >
              <IconTrash className="kind-icon" />
            </button>
          ) : null}
        </div>
      </header>

      <label className="summary-field">
        <span>NOTES</span>
        <NotesEditor
          value={account.notes}
          rows={5}
          placeholder="Account notes…"
          aria-label="Account notes"
          onChange={onNotesChange}
        />
      </label>

      {showTimeTrackingUi ? (
        <p className="tracked-total muted">
          tracked {formatTrackedDuration(sumTrackedMsForAccount(account.id))}
        </p>
      ) : null}

      <section className="moc-section">
        <div className="section-head">
          <h2>Projects</h2>
          <button
            type="button"
            className="ghost add-action"
            onClick={onCreateProject}
          >
            <IconPlus className="kind-icon" />
            Project
          </button>
        </div>
        {projects.length === 0 ? (
          <p className="empty-hint">No projects linked yet.</p>
        ) : (
          <ul className="moc-items flat project-list">
            {projects.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="project-list-btn"
                  onClick={() => onOpenProject(p.id)}
                >
                  <IconProject className="kind-icon" />
                  {p.hot ? <span className="hot-tag">HOT</span> : null}
                  <span>{p.name}</span>
                  {showTimeTrackingUi ? (
                    <span className="muted small">
                      {formatTrackedDuration(sumTrackedMsForProject(p.id))}
                    </span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
