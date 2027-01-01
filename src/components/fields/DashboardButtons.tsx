/** What colleagues see of a Topic or Item, among the page actions. Only with the dashboard on. */
import type { ComponentType } from 'react'
import { useDashboardPref } from '../../hooks/useDashboardPref'
import { tr } from '../../lib/i18n/tr'
import { IconDashboard, IconPage } from '../common/KindIcons'

type Choices = { dashboard_hidden: boolean; dashboard_notes: boolean }

/** It and its notes: lit = on the dashboard, dim = hidden from it. */
export function DashboardButtons({
  value,
  onChange,
}: {
  value: Choices
  onChange: (patch: Partial<Choices>) => void
}) {
  if (!useDashboardPref().enabled) return null
  return (
    <div className="dashboard-buttons" role="group" aria-label={tr('Team dashboard')}>
      <Toggle
        shown={!value.dashboard_hidden}
        onShow={(shown) => onChange({ dashboard_hidden: !shown })}
        show={tr('Show on dashboard')}
        hide={tr('Hide from dashboard')}
        Icon={IconDashboard}
      />
      <Toggle
        shown={value.dashboard_notes}
        onShow={(dashboard_notes) => onChange({ dashboard_notes })}
        show={tr('Show the notes on dashboard')}
        hide={tr('Hide the notes from dashboard')}
        Icon={IconPage}
      />
    </div>
  )
}

type ToggleProps = {
  shown: boolean
  onShow: (shown: boolean) => void
  show: string
  hide: string
  Icon: ComponentType<{ className?: string }>
}

function Toggle({ shown, onShow, show, hide, Icon }: ToggleProps) {
  return (
    <button
      type="button"
      className={`ghost icon-action dashboard-toggle${shown ? ' on' : ''}`}
      aria-pressed={shown}
      aria-label={show}
      title={shown ? hide : show}
      onClick={() => onShow(!shown)}
    >
      <Icon className="kind-icon" />
    </button>
  )
}
