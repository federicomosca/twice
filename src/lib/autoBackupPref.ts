import { vaultPref } from './vaultPref'

export type AutoBackup = {
  enabled: boolean
  frequency: 'daily' | 'weekly'
  /** Absolute folder; empty = <app data>/backups/<vault>. */
  folder: string
  /** Newest copies to keep. */
  keep: number
  /** ISO time of the last successful backup. */
  lastRunAt: string | null
  /** Message of the last failed attempt; cleared on success. */
  lastError: string | null
}

const DEFAULT_KEEP = 7

export function clampKeep(value: number): number {
  return Number.isFinite(value) ? Math.min(99, Math.max(1, Math.floor(value))) : DEFAULT_KEEP
}

export const autoBackupPref = vaultPref<AutoBackup>(
  'autoBackup',
  {
    enabled: false,
    frequency: 'daily',
    folder: '',
    keep: DEFAULT_KEEP,
    lastRunAt: null,
    lastError: null,
  },
  (next) => ({ ...next, keep: clampKeep(next.keep) }),
)

const DAY_MS = 24 * 60 * 60 * 1000

export function isBackupDue({ enabled, frequency, lastRunAt }: AutoBackup): boolean {
  if (!enabled) return false
  const last = Date.parse(lastRunAt ?? '')
  if (Number.isNaN(last)) return true
  return Date.now() - last >= (frequency === 'weekly' ? 7 : 1) * DAY_MS
}
