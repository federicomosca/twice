import { itemVisualStatus } from '../../lib/itemStatus'
import { IconItem } from './KindIcons'
import { StageBadge, stageBadgeLabel } from './StageBadge'

const LABELS: Record<string, string> = {
  todo: 'to do',
  in_progress: 'in progress',
  done: 'done',
  suspended: 'suspended',
}

type Props = {
  status: string
  /** Item flagged To release (white icon until it reaches production). */
  toRelease?: boolean
  stage?: string | null
  className?: string
}

/**
 * Item status mark — status circle (+ DEV/UAT badge while awaiting release).
 * Priority is a property of the item page only; lists show it on Topics.
 */
export function StatusMark({
  status,
  toRelease = false,
  stage = null,
  className,
}: Props) {
  const key = status in LABELS ? status : 'todo'
  const visual = itemVisualStatus({
    status: key as 'todo' | 'in_progress' | 'done' | 'suspended',
    to_release: toRelease,
    stage,
  })
  const pendingStage = visual === 'done_pending' ? (stage ?? 'development') : null
  const base =
    visual === 'done_pending'
      ? `done, awaiting release (${stageBadgeLabel(pendingStage!)})`
      : LABELS[key]
  const label = base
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
      {pendingStage ? <StageBadge stage={pendingStage} /> : null}
    </span>
  )
}
