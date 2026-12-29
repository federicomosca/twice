import { getWorkspaceEntityConfig } from '../../db/vaultConfig'
import { optionLabel } from '../../lib/workspaceEntityConfig'

/** Short label for a stage: DEV / UAT for the canonical ones, else its configured label. */
export function stageBadgeLabel(stage: string): string {
  if (stage === 'sviluppo') return 'DEV'
  if (stage === 'collaudo') return 'UAT'
  const opt = getWorkspaceEntityConfig().stages.find((s) => s.id === stage)
  return optionLabel(opt, stage)
}

/** Stage of an item that is Done and waiting to be released. */
export function StageBadge({ stage }: { stage: string }) {
  return <span className="stage-badge">{stageBadgeLabel(stage)}</span>
}
