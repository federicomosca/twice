import { v4 as uuid } from 'uuid'
import { loadAutoBackupPref } from './autoBackupPref'
import { loadLiveCopyPref } from './liveCopyPref'
import { getActiveWorkspaceId, loadWorkspaceRegistry } from './workspaces'

export type DashboardLanguage = 'it' | 'en'

/** Team dashboard of one vault: a read-only page in a shared folder. */
export type DashboardPref = {
  enabled: boolean
  /** Absolute folder, usually synced by OneDrive. */
  folder: string
  language: DashboardLanguage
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

const DEFAULT_DASHBOARD: DashboardPref = {
  enabled: false,
  folder: '',
  language: 'it',
  filename: '',
  lastWriteAt: null,
  lastPath: null,
  lastError: null,
  stalePaths: [],
}

/** Machine-local, like the backup settings. */
function keyFor(workspaceId: string): string {
  return `twice.dashboard.v1.${workspaceId}`
}

export function loadDashboardPref(
  workspaceId = getActiveWorkspaceId(),
): DashboardPref {
  try {
    const raw = localStorage.getItem(keyFor(workspaceId))
    return { ...DEFAULT_DASHBOARD, ...(raw ? JSON.parse(raw) : null) }
  } catch {
    return { ...DEFAULT_DASHBOARD }
  }
}

export function saveDashboardPref(
  patch: Partial<DashboardPref>,
  workspaceId = getActiveWorkspaceId(),
): DashboardPref {
  const next = { ...loadDashboardPref(workspaceId), ...patch }
  if (next.enabled && !next.filename) {
    // The random part keeps two PCs or vaults from overwriting each other.
    next.filename = `twice-dashboard-${uuid().slice(0, 8)}.html`
  }
  try {
    localStorage.setItem(keyFor(workspaceId), JSON.stringify(next))
  } catch {
    /* ignore */
  }
  return next
}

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
    const backup = loadAutoBackupPref(id)
    return (
      (backup.enabled || loadLiveCopyPref(id).enabled) &&
      isInsideFolder(backup.folder, sharedFolder)
    )
  })
}
