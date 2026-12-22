import { listAssigneeIds, listPeople, peopleOnItem, setAssignee } from '../db/people'
import type { Item, Tema } from '../db/types'
import { useDashboardPref } from './TeamSection'

type Props = {
  onShare: (shared: boolean) => void
  /** People changed: re-read them. */
  onChanged?: () => void
} & ({ kind: 'item'; owner: Item } | { kind: 'tema'; owner: Tema })

/**
 * Properties rows “people” and “on dashboard”. Each one shows only once the
 * matching Team setting is in use, so working alone stays as it was.
 */
export function TeamRows(props: Props) {
  const { kind, owner, onShare, onChanged } = props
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
          <label className="prop-key" htmlFor={`${kind}-shared-${owner.id}`}>
            on dashboard
          </label>
          <div className="prop-val">
            <label className="item-to-release-check">
              <input
                id={`${kind}-shared-${owner.id}`}
                type="checkbox"
                checked={owner.shared}
                onChange={(e) => onShare(e.target.checked)}
              />
              <span className="muted small">
                {kind === 'tema'
                  ? 'Applies to every item in this Tema, new ones included. You can still change single items.'
                  : 'Colleagues see the title, not the notes.'}
              </span>
            </label>
          </div>
        </div>
      ) : null}
    </>
  )
}
