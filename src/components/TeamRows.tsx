import {
  inheritsPeople,
  listAssigneeIds,
  listPeople,
  setAssignee,
} from '../db/people'
import type { Item, Tema } from '../db/types'
import { IconDashboard } from './KindIcons'
import { useDashboardPref } from './TeamSection'
import { tr } from '../lib/i18n/tr'

type Props = {
  onHide: (hidden: boolean) => void
  /** People changed: re-read them. */
  onChanged?: () => void
} & ({ kind: 'item'; owner: Item } | { kind: 'tema'; owner: Tema })

/**
 * Properties row “people”, with “Hide from dashboard” at its end. Each part
 * shows only once the matching Team setting is in use.
 */
export function TeamRows(props: Props) {
  const { kind, owner, onHide, onChanged } = props
  const dashboard = useDashboardPref()
  const people = listPeople()
  const assigned = listAssigneeIds(kind, owner.id)
  const hasColleagues = people.some((p) => !p.is_me)

  // An untouched Item shows its Topic's people, already chosen.
  const inherits =
    props.kind === 'item' && inheritsPeople(owner.id) && !!props.owner.tema_id
  const shown = inherits
    ? listAssigneeIds('tema', (props.owner as Item).tema_id!)
    : assigned

  const assign = (personId: string, on: boolean) => {
    // The first change makes the Topic's people the Item's own.
    if (inherits) {
      for (const id of shown) setAssignee(kind, owner.id, id, true)
    }
    setAssignee(kind, owner.id, personId, on)
    onChanged?.()
  }

  const hideButton = dashboard.enabled ? (
    <button
      id={`${kind}-hidden-${owner.id}`}
      type="button"
      // Lit = on the dashboard (the default); off = hidden from it.
      className={`people-hide${owner.dashboard_hidden ? '' : ' on'}`}
      aria-pressed={!owner.dashboard_hidden}
      aria-label={tr('Show on dashboard')}
      title={owner.dashboard_hidden ? tr('Show on dashboard') : tr('Hide from dashboard')}
      onClick={() => onHide(!owner.dashboard_hidden)}
    >
      <IconDashboard className="kind-icon" />
    </button>
  ) : null

  if (!hasColleagues && !hideButton) return null

  return (
    <div className="prop-row" role="group" aria-label={tr('People')}>
      <div className="prop-key">{hasColleagues ? tr('people') : tr('dashboard')}</div>
      <div className="prop-val">
        {hasColleagues ? (
          <>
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
          </>
        ) : null}
        {hideButton}
      </div>
    </div>
  )
}
