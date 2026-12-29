import type { ItemPriority } from '../../db/types'
import { getWorkspaceEntityConfig } from '../../db/vaultConfig'
import { isTemaListPriorityActive } from '../../lib/itemStatus'
import { IconPriority1, IconPriority2, IconPriority3 } from './KindIcons'
import { tr } from '../../lib/i18n/tr'

type Props = {
  className?: string
  title?: string
  /** Pixel size (width=height). Default 12. */
  size?: number
  /** 1 = top, 2 = default, 3 = lowest. */
  level?: ItemPriority
}

/**
 * Priority affordance — colored diamond icons from an SVG Repo /
 * Icons8 flat-color PNGs (level 1 red!, 2 yellow···, 3 green↓).
 */
export function PriorityMark({
  className,
  title,
  size = 12,
  level = 2,
}: Props) {
  const Icon =
    level === 1 ? IconPriority1 : level === 3 ? IconPriority3 : IconPriority2
  return (
    <Icon
      className={className ?? 'priority-mark'}
      title={title}
      size={size}
    />
  )
}

/**
 * The diamond of a Topic in a list: only for priority 1, and (given its Items)
 * not once they are all done or suspended.
 */
export function TemaPriorityMark({
  priority,
  items,
}: {
  priority: ItemPriority
  items?: { status: string }[]
}) {
  if (
    priority !== 1 ||
    !getWorkspaceEntityConfig().tema_priority ||
    (items && !isTemaListPriorityActive(items))
  ) {
    return null
  }
  return (
    <PriorityMark
      className="priority-mark status-priority-diamond list-priority-mark"
      level={1}
      title={tr('Priority 1')}
    />
  )
}
