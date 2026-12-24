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
import { tr } from '../lib/i18n/tr'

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
  backLabel = tr('Accounts'),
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
            kind={tr('Account')}
            help="account"
            kindIcon={<IconAccount className="kind-icon" />}
            backLabel={backLabel}
            onBack={onBack}
          />
          <TitleInput
            value={account.name}
            aria-label={tr('Account name')}
            onChange={onNameChange}
          />
        </div>
        <div className="pane-actions">
          {onDelete ? (
            <button
              type="button"
              className="ghost danger icon-action"
              title={tr('Delete')}
              aria-label={tr('Delete')}
              onClick={onDelete}
            >
              <IconTrash className="kind-icon" />
            </button>
          ) : null}
        </div>
      </header>

      <label className="summary-field">
        <span>{tr('NOTES')}</span>
        <NotesEditor
          key={account.id}
          value={account.notes}
          rows={5}
          aria-label={tr('Account notes')}
          onChange={onNotesChange}
        />
      </label>

      {showTimeTrackingUi ? (
        <p className="tracked-total muted">{tr('tracked ')}{formatTrackedDuration(sumTrackedMsForAccount(account.id))}
        </p>
      ) : null}

      <section className="moc-section">
        <div className="section-head">
          <h2>{tr('Projects')}</h2>
          <button
            type="button"
            className="ghost add-action"
            onClick={onCreateProject}
          >
            <IconPlus className="kind-icon" />{tr('Project')}</button>
        </div>
        {projects.length === 0 ? (
          <p className="empty-hint">{tr('No projects linked yet.')}</p>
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
                  {p.hot ? <span className="hot-tag">{tr('HOT')}</span> : null}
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
