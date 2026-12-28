import { useI18n } from '../hooks/useI18n'
import type { ProjectsView } from '../lib/projectsViewPref'
import { IconAccount, IconProjects } from './KindIcons'

type Props = {
  view: ProjectsView
  onSwitch: (view: ProjectsView) => void
}

/** Projects | Accounts, at the end of the title row of both pages. */
export function ViewSwitch({ view, onSwitch }: Props) {
  const { t } = useI18n()
  const options = [
    { id: 'projects', label: t('nav.projects'), Icon: IconProjects },
    { id: 'accounts', label: t('nav.accounts'), Icon: IconAccount },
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
