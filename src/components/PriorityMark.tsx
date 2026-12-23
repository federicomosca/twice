import type { ItemPriority } from '../db/types'
import { IconPriority1, IconPriority2, IconPriority3 } from './KindIcons'
import { tr } from '../lib/i18n/tr'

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

type ListPriorityProps = {
  priority?: ItemPriority | null
  /** Vault settings: Item/Tema priority on. */
  enabled?: boolean
  /** False when the entity is done/suspended (or a Tema with only those). */
  active?: boolean
  className?: string
}

/**
 * List diamond only for priority 1. Levels 2/3 stay on the Item / Tema page.
 */
export function ListPriorityMark({
  priority,
  enabled = true,
  active = true,
  className,
}: ListPriorityProps) {
  if (!enabled || !active || priority !== 1) return null
  return (
    <PriorityMark
      className={className ?? 'priority-mark status-priority-diamond list-priority-mark'}
      size={12}
      level={1}
      title={tr('Priority 1')}
    />
  )
}
