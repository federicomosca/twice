import { useApp } from '../../app/AppContext'
import {
  inheritsPeople,
  listAssigneeIds,
  listPeople,
  setAssignee,
} from '../../db/people'
import type { Item, Topic } from '../../db/types'
import { IconDashboard } from '../common/KindIcons'
import { useDashboardPref } from '../settings/TeamSection'
import { tr } from '../../lib/i18n/tr'

type Props = { kind: 'item'; owner: Item } | { kind: 'topic'; owner: Topic }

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
export function TeamRows(props: Props) {
  const { kind, owner } = props
  const { refresh } = useApp()
  const people = listPeople()
  const assigned = listAssigneeIds(kind, owner.id)
  const hasColleagues = people.some((p) => !p.is_me)

  // An untouched Item shows its Topic's people, already chosen.
  const inherits =
    props.kind === 'item' && inheritsPeople(owner.id) && !!props.owner.topic_id
  const shown = inherits
    ? listAssigneeIds('topic', (props.owner as Item).topic_id!)
    : assigned

  const assign = (personId: string, on: boolean) => {
    // The first change makes the Topic's people the Item's own.
    if (inherits) {
      for (const id of shown) setAssignee(kind, owner.id, id, true)
    }
    setAssignee(kind, owner.id, personId, on)
    refresh()
  }

  if (!hasColleagues) return null

  return (
    <div className="prop-row people-row" role="group" aria-label={tr('People')}>
      <div className="prop-key">{tr('people')}</div>
      <div className="prop-val">
        {people
          .filter((p) => shown.includes(p.id))
          .map((p) => (
            <span key={p.id} className="person-chip">
              {p.name}
              <button
                type="button"
                aria-label={tr('Remove {0}', p.name)}
                title={tr('Remove')}
                onClick={() => assign(p.id, false)}
              >
                ×
              </button>
            </span>
          ))}
        {shown.length < people.length ? (
          <select
            className="person-picklist"
            aria-label={tr('Add a person')}
            value=""
            onChange={(e) => {
              if (e.target.value) assign(e.target.value, true)
            }}
          >
            <option value="">{tr('Add a person…')}</option>
            {people
              .filter((p) => !shown.includes(p.id))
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
