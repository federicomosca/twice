import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { listPeople, readAssignees, setAssignees } from '../../db/people'
import type { Item, Topic } from '../../db/types'
import { IconDashboard, IconTeam } from '../common/KindIcons'
import { Dialog } from '../dialogs/Dialog'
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

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((word) => word.charAt(0))
    .slice(0, 2)
    .join('')

/** Who works on it: opens the choice. Shown once there are colleagues. */
export function TeamButton({ kind, owner }: { kind: 'item' | 'topic'; owner: Item | Topic }) {
  const { refresh } = useApp()
  const [choosing, setChoosing] = useState(false)
  const people = listPeople()
  if (!people.some((p) => !p.is_me)) return null

  // An untouched Item shows the people of its Topic: the first change makes them its own.
  const work = { ...owner, kind }
  const chosen = readAssignees()(work)
  const names = people.filter((p) => chosen.includes(p.id)).map((p) => p.name)
  const toggle = (id: string) => {
    setAssignees(work, chosen.includes(id) ? chosen.filter((c) => c !== id) : [...chosen, id])
    refresh()
  }
  const label = names.length > 0 ? tr('Team: {0}', names.join(', ')) : tr('Team: choose who works on it')

  return (
    <>
      <button
        type="button"
        className="ghost icon-action"
        title={label}
        aria-label={label}
        onClick={() => setChoosing(true)}
      >
        <IconTeam className="kind-icon" />
      </button>
      {choosing ? (
        <Dialog
          title={tr('Who works on “{0}”', owner.title)}
          cancelLabel={tr('Close')}
          onClose={() => setChoosing(false)}
        >
          <div className="team-tiles">
            {people.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={chosen.includes(p.id)}
                onClick={() => toggle(p.id)}
              >
                <span className="team-initials">{initials(p.name)}</span>
                <span className="one-line">{p.name}</span>
              </button>
            ))}
          </div>
        </Dialog>
      ) : null}
    </>
  )
}
