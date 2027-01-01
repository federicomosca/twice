/** What colleagues see of a Topic or Item, among the page actions. Only with the dashboard on. */
import type { ComponentType } from 'react'
import { useDashboardPref } from '../../hooks/useDashboardPref'
import { tr } from '../../lib/i18n/tr'
import { IconDashboard, IconPage } from '../common/KindIcons'

type Props = { shown: boolean; onShow: (shown: boolean) => void }

/** Lit = on the dashboard; dim = hidden from it. */
function Toggle({
  shown,
  onShow,
  show,
  hide,
  Icon,
}: Props & { show: string; hide: string; Icon: ComponentType<{ className?: string }> }) {
  if (!useDashboardPref().enabled) return null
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

export const DashboardToggle = (props: Props) => (
  <Toggle {...props} show={tr('Show on dashboard')} hide={tr('Hide from dashboard')} Icon={IconDashboard} />
)

export const DashboardNotesToggle = (props: Props) => (
  <Toggle
    {...props}
    show={tr('Show the notes on dashboard')}
    hide={tr('Hide the notes from dashboard')}
    Icon={IconPage}
  />
)
