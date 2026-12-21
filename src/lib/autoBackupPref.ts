import { getActiveWorkspaceId } from './workspaces'

export type AutoBackupFrequency = 'daily' | 'weekly'

export type AutoBackupPref = {
  enabled: boolean
  frequency: AutoBackupFrequency
  /** Absolute folder; empty = <app data>/backups/<vault>. */
  folder: string
  /** Newest copies to keep. */
  keep: number
  /** ISO time of the last successful backup. */
  lastRunAt: string | null
  /** Message of the last failed attempt; cleared on success. */
  lastError: string | null
}

export const DEFAULT_KEEP = 7
export const MAX_KEEP = 99

export const DEFAULT_AUTO_BACKUP: AutoBackupPref = {
  enabled: false,
  frequency: 'daily',
  folder: '',
  keep: DEFAULT_KEEP,
  lastRunAt: null,
  lastError: null,
}

/** Machine-local (folder paths differ per PC), so not part of the vault. */
function keyFor(workspaceId: string): string {
  return `twice.autoBackup.v1.${workspaceId}`
}

export function clampKeep(n: unknown): number {
  const v = Math.floor(Number(n))
  if (!Number.isFinite(v)) return DEFAULT_KEEP
  return Math.min(MAX_KEEP, Math.max(1, v))
}

export function loadAutoBackupPref(
  workspaceId = getActiveWorkspaceId(),
): AutoBackupPref {
  try {
    const raw = localStorage.getItem(keyFor(workspaceId))
    if (!raw) return { ...DEFAULT_AUTO_BACKUP }
    const o = JSON.parse(raw) as Partial<AutoBackupPref>
    return {
      enabled: o.enabled === true,
      frequency: o.frequency === 'weekly' ? 'weekly' : 'daily',
      folder: typeof o.folder === 'string' ? o.folder : '',
      keep: clampKeep(o.keep ?? DEFAULT_KEEP),
      lastRunAt: typeof o.lastRunAt === 'string' ? o.lastRunAt : null,
      lastError: typeof o.lastError === 'string' ? o.lastError : null,
    }
  } catch {
    return { ...DEFAULT_AUTO_BACKUP }
  }
}

export function saveAutoBackupPref(
  patch: Partial<AutoBackupPref>,
  workspaceId = getActiveWorkspaceId(),
): AutoBackupPref {
  const next = { ...loadAutoBackupPref(workspaceId), ...patch }
  next.keep = clampKeep(next.keep)
  try {
    localStorage.setItem(keyFor(workspaceId), JSON.stringify(next))
  } catch {
    /* ignore */
  }
  return next
}

const FREQUENCY_MS: Record<AutoBackupFrequency, number> = {
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
}

export function isBackupDue(pref: AutoBackupPref, now = Date.now()): boolean {
  if (!pref.enabled) return false
  if (!pref.lastRunAt) return true
  const last = Date.parse(pref.lastRunAt)
  if (!Number.isFinite(last)) return true
  return now - last >= FREQUENCY_MS[pref.frequency]
}
