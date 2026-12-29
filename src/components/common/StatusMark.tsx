import { itemVisualStatus } from '../../lib/itemStatus'
import { IconItem } from './KindIcons'
import { StageBadge, stageBadgeLabel } from './StageBadge'

const LABELS: Record<string, string> = {
  todo: 'to do',
  in_progress: 'in progress',
  done: 'done',
  suspended: 'suspended',
}

/** The status of an Item in a list: its icon and, while it waits for a release, DEV or UAT. */
export function StatusMark({
  status,
  toRelease = false,
  stage = null,
}: {
  status: string
  /** Item flagged To release (white icon until it reaches production). */
  toRelease?: boolean
  stage?: string | null
}) {
  const key = status in LABELS ? status : 'todo'
  const visual = itemVisualStatus({
    status: key as 'todo' | 'in_progress' | 'done' | 'suspended',
    to_release: toRelease,
    stage,
  })
  const waitingAt = visual === 'done_pending' ? (stage ?? 'development') : null
  return (
    <span
      className="status-priority-marks"
      title={waitingAt ? `done, awaiting release (${stageBadgeLabel(waitingAt)})` : LABELS[key]}
    >
      <IconItem status={visual} className={`kind-icon item-icon ${visual}`} />
      {waitingAt ? <StageBadge stage={waitingAt} /> : null}
    </span>
  )
}
