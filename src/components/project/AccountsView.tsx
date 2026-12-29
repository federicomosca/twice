import { useApp } from '../../app/AppContext'
import { updateAccount } from '../../db/accounts'
import { ColorPicker } from '../common/ColorPicker'
import { trackedMs } from '../../db/time'
import { IconAccount, IconPortfolio, IconClock, IconProject } from '../common/KindIcons'
import { plural } from '../../lib/i18n/plural'
import { tr } from '../../lib/i18n/tr'
import { ViewSwitch } from '../common/ViewSwitch'
import { formatTrackedDuration } from '../../lib/duration'
import { PageHeader } from '../common/PageHeader'
import { AddButton } from '../common/AddButton'

const projectCount = (n: number) => plural(n, 'project', 'projects')

export function AccountsListView() {
  const { tree, open, create, refresh } = useApp()
  return (
    <div className="pane">
      <PageHeader
        title={tr('Portfolio')}
        help="accounts"
        beside={<ViewSwitch view="accounts" />}
        kind={tr('Portfolio')}
        kindIcon={<IconPortfolio className="kind-icon" />}
        fallback={{ kind: 'pickup' }}
      />

      <div className="list-actions roomy">
        <AddButton onClick={() => create({ type: 'account' })}>{tr('Account')}</AddButton>
      </div>

      {tree.accounts.length === 0 ? (
        <p className="empty-hint">{tr('No accounts yet. Create one to get started.')}</p>
      ) : (
        <ul className="list-rows">
          {tree.accounts.map((account) => (
            <li key={account.id} className="list-row">
              <button
                type="button"
                className="list-row-open"
                onClick={() => open({ kind: 'account', id: account.id })}
              >
                <IconAccount className="kind-icon" />
                <span className="list-row-name one-line">{account.name}</span>
              </button>
              <span
                className="list-row-count muted small"
                role="img"
                title={projectCount(account.projects.length)}
                aria-label={projectCount(account.projects.length)}
              >
                {account.projects.length}
                <IconProject className="kind-icon" />
              </span>
              <span className="list-row-time muted small">
                {formatTrackedDuration(trackedMs({ kind: 'account', id: account.id }))}
                <IconClock className="kind-icon" />
              </span>
              <ColorPicker
                value={account.color}
                title={tr('Account color')}
                label={tr('{0} color', account.name)}
                onChange={(color) => {
                  updateAccount(account.id, { color })
                  refresh()
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
