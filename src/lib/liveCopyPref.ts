import { v4 as uuid } from 'uuid'
import { getActiveWorkspaceId, loadWorkspaceRegistry } from './workspaces'

/** Live copy of one vault. The folder is shared with the automatic backup. */
export type LiveCopyPref = {
  enabled: boolean
  /**
   * File name without extension, chosen when the live copy is first turned on.
   * It holds a random part, so a new installation (or another PC) pointed at
   * the same folder never overwrites the copy of this one.
   */
  stem: string
  /** ISO time of the last successful copy. */
  lastCopyAt: string | null
  /** Absolute path of the last successful copy. */
  lastPath: string | null
  /** Message of the last failed attempt; cleared on success. */
  lastError: string | null
}

export const DEFAULT_LIVE_COPY: LiveCopyPref = {
  enabled: false,
  stem: '',
  lastCopyAt: null,
  lastPath: null,
  lastError: null,
}

/** Machine-local, like the automatic backup settings. */
function keyFor(workspaceId: string): string {
  return `twice.liveCopy.v1.${workspaceId}`
}

const textOrNull = (v: unknown) => (typeof v === 'string' && v ? v : null)

export function loadLiveCopyPref(
  workspaceId = getActiveWorkspaceId(),
): LiveCopyPref {
  try {
    const raw = localStorage.getItem(keyFor(workspaceId))
    if (!raw) return { ...DEFAULT_LIVE_COPY }
    const o = JSON.parse(raw) as Partial<LiveCopyPref>
    return {
      enabled: o.enabled === true,
      stem: textOrNull(o.stem) ?? '',
      lastCopyAt: textOrNull(o.lastCopyAt),
      lastPath: textOrNull(o.lastPath),
      lastError: textOrNull(o.lastError),
    }
  } catch {
    return { ...DEFAULT_LIVE_COPY }
  }
}

export function saveLiveCopyPref(
  patch: Partial<LiveCopyPref>,
  workspaceId = getActiveWorkspaceId(),
): LiveCopyPref {
  const next = { ...loadLiveCopyPref(workspaceId), ...patch }
  if (next.enabled && !next.stem) next.stem = newStem(workspaceId)
  try {
    localStorage.setItem(keyFor(workspaceId), JSON.stringify(next))
  } catch {
    /* ignore */
  }
  return next
}

/**
 * `twice-live-copy-<vault name>-<random>`. It must not start with the vault
 * storage key: the automatic backup prunes old files by that prefix.
 */
function newStem(workspaceId: string): string {
  const name =
    loadWorkspaceRegistry().workspaces.find((w) => w.id === workspaceId)
      ?.name ?? ''
  const slug = name
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 40)
  return `twice-live-copy-${slug || 'vault'}-${uuid().slice(0, 8)}`
}
