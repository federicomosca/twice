import { useApp } from '../../app/AppContext'
import { tr } from '../../lib/i18n/tr'
import { IconAccount, IconProjects } from './KindIcons'
import { type ProjectsView, projectsViewPref } from '../../lib/appPrefs'

/** Projects | Accounts, at the end of the title row of both pages. */
export function ViewSwitch({ view }: { view: ProjectsView }) {
  const { replace } = useApp()
  const switchTo = (other: ProjectsView) => {
    // Remembered: it is the one the Portfolio button opens.
    projectsViewPref.save(other)
    replace({ kind: other })
  }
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
          onClick={view === id ? undefined : () => switchTo(id)}
        >
          <Icon className="kind-icon" />
          {label}
        </button>
      ))}
    </div>
  )
}
