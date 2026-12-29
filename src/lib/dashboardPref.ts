import { v4 as uuid } from 'uuid'
import type { AppLanguage } from './appPrefs'
import { autoBackupPref } from './autoBackupPref'
import { liveCopyPref } from './liveCopyPref'
import { vaultPref } from './vaultPref'
import { loadWorkspaceRegistry } from './workspaces'

/** Team dashboard of one vault: a read-only page in a shared folder. */
export type Dashboard = {
  enabled: boolean
  /** Absolute folder, usually synced by OneDrive. */
  folder: string
  language: AppLanguage
  /** Chosen when first turned on, so that colleagues keep the same link. */
  filename: string
  /** ISO time of the last page written. */
  lastWriteAt: string | null
  lastPath: string | null
  /** Message of the last failed attempt; cleared on success. */
  lastError: string | null
  /** Pages left in a folder no longer used, still to be removed. */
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
        { ...next, filename: `twice-dashboard-${uuid().slice(0, 8)}.html` }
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
  return loadWorkspaceRegistry().workspaces.some(({ id }) => {
    const backup = autoBackupPref.load(id)
    return (
      (backup.enabled || liveCopyPref.load(id).enabled) &&
      isInsideFolder(backup.folder, sharedFolder)
    )
  })
}
