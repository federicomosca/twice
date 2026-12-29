import { getVaultEntityConfig } from '../../db/vaultConfig'
import type { Item } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { itemVisualStatus } from '../../lib/itemStatus'
import { isLate } from '../../lib/today'
import { optionLabel } from '../../lib/vaultEntityConfig'
import { IconItem } from './KindIcons'

const LABELS = {
  todo: 'To do',
  in_progress: 'In progress',
  done: 'Done',
  suspended: 'Suspended',
}

/** DEV and UAT for the stages everyone has, else the name the vault gives it. */
function stageLabel(stage: string): string {
  if (stage === 'development') return 'DEV'
  if (stage === 'testing') return 'UAT'
  return optionLabel(
    getVaultEntityConfig().stages.find((s) => s.id === stage),
    stage,
  )
}

type Props = { item: Pick<Item, 'status' | 'to_release' | 'stage' | 'due_at'> }

/** The circle of an Item, with the colour of its status, and a “!” when it is late. */
export function ItemIcon({ item }: Props) {
  const visual = itemVisualStatus(item)
  return (
    <span className="item-mark">
      <IconItem status={visual} className={`kind-icon item-icon ${visual}`} />
      {isLate(item) ? <span className="late-mark" title={tr('Late')}>!</span> : null}
    </span>
  )
}

/** The status of an Item in a list. Done but still to release, it shows its stage too. */
export function StatusMark({ item }: Props) {
  const waitingAt =
    itemVisualStatus(item) === 'done_pending' ? stageLabel(item.stage ?? 'development') : null
  const status = tr(LABELS[item.status])
  return (
    <span
      className="status-priority-marks"
      title={
        waitingAt
          ? tr('Done, awaiting release ({0})', waitingAt)
          : isLate(item)
            ? `${status} · ${tr('Late')}`
            : status
      }
    >
      <ItemIcon item={item} />
      {waitingAt ? <span className="stage-badge">{waitingAt}</span> : null}
    </span>
  )
}
