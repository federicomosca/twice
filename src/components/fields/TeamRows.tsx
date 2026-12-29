import { useApp } from '../../app/AppContext'
import { listPeople, readAssignees, setAssignees } from '../../db/people'
import type { Item, Topic } from '../../db/types'
import { IconDashboard } from '../common/KindIcons'
import { useDashboardPref } from '../../hooks/useDashboardPref'
import { tr } from '../../lib/i18n/tr'

/** On / off the dashboard, among the page actions. Shows with its Team setting. */
export function DashboardToggle({
  hidden,
  onHide,
}: {
  hidden: boolean
  onHide: (hidden: boolean) => void
}) {
  if (!useDashboardPref().enabled) return null
  const label = hidden ? tr('Show on dashboard') : tr('Hide from dashboard')
  return (
    <button
      type="button"
      // Lit = on the dashboard (the default); dim = hidden from it.
      className={`ghost icon-action dashboard-toggle${hidden ? '' : ' on'}`}
      aria-pressed={!hidden}
      aria-label={tr('Show on dashboard')}
      title={label}
      onClick={() => onHide(!hidden)}
    >
      <IconDashboard className="kind-icon" />
    </button>
  )
}

/** Properties row “people”, shown once there are colleagues. */
export function TeamRows({ kind, owner }: { kind: 'item' | 'topic'; owner: Item | Topic }) {
  const { refresh } = useApp()
  const people = listPeople()
  if (!people.some((p) => !p.is_me)) return null

  // An untouched Item shows the people of its Topic: the first change makes them its own.
  const work = { ...owner, kind }
  const chosen = readAssignees()(work)
  const choose = (ids: string[]) => {
    setAssignees(work, ids)
    refresh()
  }

  return (
    <div className="prop-row people-row" role="group" aria-label={tr('People')}>
      <div className="prop-key">{tr('people')}</div>
      <div className="prop-val">
        {people
          .filter((p) => chosen.includes(p.id))
          .map((p) => (
            <span key={p.id} className="person-chip">
              {p.name}
              <button
                type="button"
                aria-label={tr('Remove {0}', p.name)}
                title={tr('Remove')}
                onClick={() => choose(chosen.filter((id) => id !== p.id))}
              >
                ×
              </button>
            </span>
          ))}
        {chosen.length < people.length ? (
          <select
            className="person-picklist"
            aria-label={tr('Add a person')}
            value=""
            onChange={(e) => {
              if (e.target.value) choose([...chosen, e.target.value])
            }}
          >
            <option value="">{tr('Add a person…')}</option>
            {people
              .filter((p) => !chosen.includes(p.id))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        ) : null}
      </div>
    </div>
  )
}
