import { useApp } from '../../app/AppContext'
import { updateAccount } from '../../db/accounts'
import { ColorPicker } from '../common/ColorPicker'
import { sumTrackedMsForAccount } from '../../db/timeAndActivity'
import { IconAccount, IconPortfolio, IconPlus, IconClock, IconProject } from '../common/KindIcons'
import { PaneBackNav } from '../common/PaneBackNav'
import { tr } from '../../lib/i18n/tr'
import { ViewSwitch } from '../common/ViewSwitch'
import { PageHelp } from '../common/PageHelp'
import { formatTrackedDuration } from '../../lib/duration'

const projectCount = (n: number) => `${n} ${n === 1 ? 'project' : 'projects'}`

export function AccountsListView() {
  const { tree, open, create, refresh } = useApp()
  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Portfolio')}
            kindIcon={<IconPortfolio className="kind-icon" />}
            fallback={{ kind: 'pickup' }}
          />
          <div className="page-title">
            <h1>{tr('Portfolio')}</h1>
            <PageHelp page="accounts" />
            <ViewSwitch view="accounts" />
          </div>
        </div>
      </header>

      <div className="list-actions roomy">
        <button type="button" className="ghost add-action" onClick={() => create({ type: 'account' })}>
          <IconPlus className="kind-icon" />{tr('Account')}</button>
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
                <span className="list-row-name">{account.name}</span>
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
                {formatTrackedDuration(sumTrackedMsForAccount(account.id))}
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
