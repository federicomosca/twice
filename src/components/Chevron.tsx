import { IconTreeCollapsed, IconTreeExpanded } from './KindIcons'

/** The arrow of what opens and closes. */
export function Chevron({ open }: { open: boolean }) {
  const Icon = open ? IconTreeExpanded : IconTreeCollapsed
  return <Icon className={`chevron kind-icon ${open ? 'open' : ''}`} />
}
