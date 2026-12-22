import { listAssigneeIds, listPeople, peopleOnItem, setAssignee } from '../db/people'
import type { Item, Tema } from '../db/types'
import { ToggleButton } from './ToggleButton'
import { useDashboardPref } from './TeamSection'

type Props = {
  onHide: (hidden: boolean) => void
  /** People changed: re-read them. */
  onChanged?: () => void
} & ({ kind: 'item'; owner: Item } | { kind: 'tema'; owner: Tema })

/**
 * Properties rows “people” and “dashboard”. Each one shows only once the
 * matching Team setting is in use, so working alone stays as it was.
 */
export function TeamRows(props: Props) {
  const { kind, owner, onHide, onChanged } = props
  const dashboard = useDashboardPref()
  const people = listPeople()
  const assigned = listAssigneeIds(kind, owner.id)
  const hasColleagues = people.some((p) => !p.is_me)

  let hint = ''
  if (assigned.length === 0) {
    const inherited =
      props.kind === 'item'
        ? peopleOnItem(props.owner, people)
        : people.filter((p) => p.is_me)
    const names = inherited.map((p) => (p.is_me ? 'you' : p.name)).join(', ')
    if (names) hint = `Nobody ticked: ${names}`
  }

  return (
    <>
      {hasColleagues ? (
        <div className="prop-row" role="group" aria-label="People">
          <div className="prop-key">people</div>
          <div className="prop-val">
            {people.map((p) => (
              <label key={p.id} className="check">
                <input
                  type="checkbox"
                  checked={assigned.includes(p.id)}
                  onChange={(e) => {
                    setAssignee(kind, owner.id, p.id, e.target.checked)
                    onChanged?.()
                  }}
                />
                {p.name}
              </label>
            ))}
            {hint ? <span className="muted small">{hint}</span> : null}
          </div>
        </div>
      ) : null}
      {dashboard.enabled ? (
        <div className="prop-row">
          <div className="prop-key">dashboard</div>
          <div className="prop-val">
            <ToggleButton
              id={`${kind}-hidden-${owner.id}`}
              pressed={owner.dashboard_hidden}
              onChange={onHide}
            >
              Hide from dashboard
            </ToggleButton>
          </div>
        </div>
      ) : null}
    </>
  )
}
