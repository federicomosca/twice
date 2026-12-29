import { ColorPicker } from './ColorPicker'
import type { TreeAccount } from '../db/types'
import { sumTrackedMsForAccount } from '../db/timeAndActivity'
import { IconAccount, IconPortfolio, IconPlus, IconClock, IconProject } from './KindIcons'
import { PaneBackNav } from './PaneBackNav'
import { tr } from '../lib/i18n/tr'
import { ViewSwitch } from './ViewSwitch'
import { PageHelp } from './PageHelp'
import type { ProjectsView } from '../lib/appPrefs'
import { formatTrackedDuration } from '../lib/duration'

type ListProps = {
  tree: TreeAccount[]
  onBack: () => void
  backLabel?: string
  onOpen: (accountId: string) => void
  onCreate: () => void
  onSwitchView: (view: ProjectsView) => void
  onColorChange: (accountId: string, color: string) => void
}

const projectCount = (n: number) => `${n} ${n === 1 ? 'project' : 'projects'}`

export function AccountsListView({
  tree,
  onBack,
  backLabel = 'Home',
  onOpen,
  onCreate,
  onSwitchView,
  onColorChange,
}: ListProps) {
  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Portfolio')}
            kindIcon={<IconPortfolio className="kind-icon" />}
            backLabel={backLabel}
            onBack={onBack}
          />
          <div className="page-title">
            <h1>{tr('Portfolio')}</h1>
            <PageHelp page="accounts" />
            <ViewSwitch view="accounts" onSwitch={onSwitchView} />
          </div>
        </div>
      </header>

      <div className="list-actions roomy">
        <button type="button" className="ghost add-action" onClick={onCreate}>
          <IconPlus className="kind-icon" />{tr('Account')}</button>
      </div>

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
              <span className="list-row-time muted small">
                {formatTrackedDuration(sumTrackedMsForAccount(account.id))}
                <IconClock className="kind-icon" />
              </span>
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
