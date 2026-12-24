import { ColorPicker } from './ColorPicker'
import type { TreeAccount } from '../db/types'
import { formatTrackedDuration, sumTrackedMsForAccount } from '../db/timeAndActivity'
import { IconAccount, IconPlus, IconClock, IconProject } from './KindIcons'
import { PaneBackNav } from './PaneBackNav'
import { tr } from '../lib/i18n/tr'
import { PageHelp } from './PageHelp'

type ListProps = {
  tree: TreeAccount[]
  onBack: () => void
  backLabel?: string
  onOpen: (accountId: string) => void
  onCreate: () => void
  onColorChange: (accountId: string, color: string) => void
  showTimeTrackingUi?: boolean
}

const projectCount = (n: number) => `${n} ${n === 1 ? 'project' : 'projects'}`

export function AccountsListView({
  tree,
  onBack,
  backLabel = 'Home',
  onOpen,
  onCreate,
  onColorChange,
  showTimeTrackingUi = true,
}: ListProps) {
  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Accounts')}
            kindIcon={<IconAccount className="kind-icon" />}
            backLabel={backLabel}
            onBack={onBack}
          />
          <div className="page-title">
            <h1>{tr('Accounts')}</h1>
            <PageHelp page="accounts" />
          </div>
        </div>
        <div className="pane-actions">
          <button type="button" className="add-action" onClick={onCreate}>
            <IconPlus className="kind-icon" />{tr('Account')}</button>
        </div>
      </header>

      {tree.length === 0 ? (
        <p className="empty-hint">{tr('No accounts yet. Create one to get started.')}</p>
      ) : (
        <ul className="list-rows">
          {tree.map((account) => (
            <li key={account.id} className="list-row">
              <button
                type="button"
                className="list-row-open"
                onClick={() => onOpen(account.id)}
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
              {showTimeTrackingUi ? (
                <span className="list-row-time muted small">
                  {formatTrackedDuration(sumTrackedMsForAccount(account.id))}
                  <IconClock className="kind-icon" />
                </span>
              ) : null}
              <ColorPicker
                value={account.color}
                title={tr('Account color')}
                label={tr('{0} color', account.name)}
                onChange={(color) => onColorChange(account.id, color)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
