import { tr } from '../lib/i18n/tr'
import { IconAccount, IconProjects } from './KindIcons'
import type { ProjectsView } from '../lib/appPrefs'

type Props = {
  view: ProjectsView
  onSwitch: (view: ProjectsView) => void
}

/** Projects | Accounts, at the end of the title row of both pages. */
export function ViewSwitch({ view, onSwitch }: Props) {
  const options = [
    { id: 'projects', label: tr('Projects'), Icon: IconProjects },
    { id: 'accounts', label: tr('Accounts'), Icon: IconAccount },
  ] as const
  return (
    <div className="view-switch" role="group">
      {options.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={view === id}
          onClick={view === id ? undefined : () => onSwitch(id)}
        >
          <Icon className="kind-icon" />
          {label}
        </button>
      ))}
    </div>
  )
}
