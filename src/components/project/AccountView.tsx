import type { CSSProperties } from 'react'
import { useApp } from '../../app/AppContext'
import { accountNameError, deleteAccount, updateAccount } from '../../db/accounts'
import type { Account } from '../../db/types'
import { trackedMs } from '../../db/time'
import { DeleteButton } from '../common/DeleteButton'
import { IconAccount, IconProject } from '../common/KindIcons'
import { NotesEditor } from '../notes/NotesEditor'
import { tr } from '../../lib/i18n/tr'
import { formatTrackedDuration } from '../../lib/duration'
import { RecordHeader } from '../common/PageHeader'
import { AddButton } from '../common/AddButton'

export function AccountView({ account }: { account: Account }) {
  const { tree, open, refresh, flash, askDelete } = useApp()
  const projects = tree.accounts.find((a) => a.id === account.id)?.projects ?? []
  const change = (patch: Partial<Pick<Account, 'name' | 'notes'>>) => {
    updateAccount(account.id, patch)
    refresh()
  }

  return (
    <div
      className="pane account-pane"
      style={
        {
          ['--account-color']: account.color,
        } as CSSProperties
      }
    >
      <RecordHeader
        title={account.name}
        titleLabel={tr('Account name')}
        onRename={(name) => {
          const error = accountNameError(name, account.id)
          if (error) flash(error)
          else change({ name })
        }}
        kind={tr('Account')}
        help="account"
        kindIcon={<IconAccount className="kind-icon" />}
        fallback={{ kind: 'accounts' }}
        actions={
          <DeleteButton
            onClick={() =>
              askDelete({
                title: tr('Delete account “{0}”?', account.name),
                message: tr('This permanently removes the account. Its projects stay, without an account.'),
                run: () => deleteAccount(account.id),
                done: tr('Account deleted'),
                after: { kind: 'accounts' },
              })
            }
          />
        }
      />

      <label className="summary-field">
        <span>{tr('NOTES')}</span>
        <NotesEditor
          key={account.id}
          value={account.notes}
          rows={5}
          aria-label={tr('Account notes')}
          onChange={(notes) => change({ notes })}
        />
      </label>

      <p className="tracked-total muted">{tr('tracked ')}{formatTrackedDuration(trackedMs({ kind: 'account', id: account.id }))}
      </p>

      <section className="moc-section">
        <div className="section-head">
          <h2>{tr('Projects')}</h2>
          <AddButton onClick={() => open({ kind: 'new-project', accountId: account.id })}>
            {tr('Project')}
          </AddButton>
        </div>
        {projects.length === 0 ? (
          <p className="empty-hint">{tr('No projects linked yet.')}</p>
        ) : (
          <ul className="moc-items flat">
            {projects.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="project-list-btn"
                  onClick={() => open({ kind: 'project', id: p.id })}
                >
                  <IconProject className="kind-icon" />
                  {p.hot ? <span className="hot-tag">{tr('HOT')}</span> : null}
                  <span>{p.name}</span>
                  <span className="muted small">
                    {formatTrackedDuration(trackedMs({ kind: 'project', id: p.id }))}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
