import { getVaultEntityConfig } from '../../db/vaultConfig'
import type { ItemStatus } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { itemVisualStatus } from '../../lib/itemStatus'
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

type Props = {
  status: ItemStatus
  /** To be released: once done it is white, with its stage, until it reaches production. */
  toRelease?: boolean
  stage?: string | null
}

/** The status of an Item in a list. */
export function StatusMark({ status, toRelease = false, stage = null }: Props) {
  const visual = itemVisualStatus({ status, to_release: toRelease, stage })
  const waitingAt = visual === 'done_pending' ? stageLabel(stage ?? 'development') : null
  return (
    <span
      className="status-priority-marks"
      title={waitingAt ? tr('Done, awaiting release ({0})', waitingAt) : tr(LABELS[status])}
    >
      <IconItem status={visual} className={`kind-icon item-icon ${visual}`} />
      {waitingAt ? <span className="stage-badge">{waitingAt}</span> : null}
    </span>
  )
}
