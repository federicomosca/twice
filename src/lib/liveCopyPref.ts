import { v4 as uuid } from 'uuid'
import { vaultPref } from './vaultPref'
import { loadWorkspaceRegistry } from './workspaces'

/** Live copy of one vault. The folder is shared with the automatic backup. */
export type LiveCopy = {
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

export const liveCopyPref = vaultPref<LiveCopy>(
  'liveCopy',
  { enabled: false, stem: '', lastCopyAt: null, lastPath: null, lastError: null },
  (next, vaultId) => (next.enabled && !next.stem ? { ...next, stem: newStem(vaultId) } : next),
)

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
