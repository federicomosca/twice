import type { AppLanguage } from './appPrefs'
import { autoBackupPref } from './autoBackupPref'
import { liveCopyPref } from './liveCopyPref'
import { vaultPref } from './vaultPref'
import { loadVaultRegistry } from '../vault/registry'

/** What one vault shares on the team dashboard, and where. */
export type Dashboard = {
  enabled: boolean
  /** Absolute folder, usually synced by OneDrive. */
  folder: string
  language: AppLanguage
  /** Of its data. Chosen when first turned on; up to version 4.5 it ended in `.html`. */
  filename: string
  /** ISO time of the last data written. */
  lastWriteAt: string | null
  lastPath: string | null
  /** Message of the last failed attempt; cleared on success. */
  lastError: string | null
  /** Files no longer used, still to be removed. */
  stalePaths: string[]
}

export const dashboardPref = vaultPref<Dashboard>(
  'dashboard',
  {
    enabled: false,
    folder: '',
    language: 'it',
    filename: '',
    lastWriteAt: null,
    lastPath: null,
    lastError: null,
    stalePaths: [],
  },
  (next) =>
    next.enabled && !next.filename
      ? // The random part keeps two PCs or vaults from overwriting each other.
        { ...next, filename: `twice-dashboard-${crypto.randomUUID().slice(0, 8)}.js` }
      : next,
)

function comparable(folder: string): string {
  const path = folder
    .trim()
    .replace(/^"|"$/g, '')
    .replace(/[\\/]+/g, '/')
    .replace(/\/$/, '')
  return `${path.toLowerCase()}/`
}

/** A backup there would hand the whole vault to everyone who sees the page. */
export function isInsideFolder(folder: string, parent: string): boolean {
  if (!folder.trim() || !parent.trim()) return false
  return comparable(folder).startsWith(comparable(parent))
}

/** True when some vault is backed up inside `sharedFolder`. */
export function hasBackupInside(sharedFolder: string): boolean {
  return loadVaultRegistry().workspaces.some(({ id }) => {
    const backup = autoBackupPref.load(id)
    return (
      (backup.enabled || liveCopyPref.load(id).enabled) &&
      isInsideFolder(backup.folder, sharedFolder)
    )
  })
}
