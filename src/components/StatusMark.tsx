import type { ItemPriority } from '../db/types'
import { DEFAULT_ITEM_PRIORITY, priorityLabel } from '../lib/itemPriority'
import { isActivePriorityStatus, itemVisualStatus } from '../lib/itemStatus'
import { IconItem } from './KindIcons'
import { ListPriorityMark } from './PriorityMark'

const LABELS: Record<string, string> = {
  todo: 'to do',
  in_progress: 'in progress',
  done: 'done',
  suspended: 'suspended',
}

type Props = {
  status: string
  /** Priority level 1|2|3 — list diamond only when priority is 1 (todo). */
  priority?: ItemPriority
  /** Item flagged To release (white icon until it reaches production). */
  toRelease?: boolean
  stage?: string | null
  className?: string
}

/**
 * Item status mark — status circle + priority diamond.
 * List badge only for priority 1 (top); 2/3 stay editable on the item page.
 */
export function StatusMark({
  status,
  priority = DEFAULT_ITEM_PRIORITY,
  toRelease = false,
  stage = null,
  className,
}: Props) {
  const key = status in LABELS ? status : 'todo'
  const active = isActivePriorityStatus(key)
  const showPriority = active && priority === 1
  const visual = itemVisualStatus({
    status: key as 'todo' | 'in_progress' | 'done' | 'suspended',
    to_release: toRelease,
    stage,
  })
  const base =
    visual === 'done_pending' ? 'done, awaiting release' : LABELS[key]
  const label = showPriority
    ? `${base}, priority ${priorityLabel(priority)}`
    : base
  return (
    <span
      className={['status-priority-marks', className ?? '']
        .filter(Boolean)
        .join(' ')}
      title={label}
    >
      <IconItem
        status={visual}
        className={['kind-icon', 'item-icon', visual, 'status-mark-icon']
          .filter(Boolean)
          .join(' ')}
      />
      <ListPriorityMark priority={priority} active={active} />
    </span>
  )
}
