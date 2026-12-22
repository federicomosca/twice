/**
 * Live copy: shortly after each save, the vault file is mirrored to the folder
 * chosen for backups. The desktop side copies the saved file as it is on disk,
 * so an encrypted vault stays encrypted. Dated backups are separate files.
 */
import { flushPersist, subscribeVaultSaved } from './client'
import {
  cancelLiveCopy,
  isDesktopApp,
  queueLiveCopy,
  saveLiveCopy,
} from './desktopStore'
import { loadAutoBackupPref } from '../lib/autoBackupPref'
import { loadLiveCopyPref, saveLiveCopyPref } from '../lib/liveCopyPref'
import { errorDetail } from '../lib/vaultErrors'
import { getActiveWorkspaceId, loadWorkspaceRegistry } from '../lib/workspaces'

const MB = 1024 * 1024
export const RETRY_MS = 60_000

/**
 * Wait between a change and its copy. Every copy makes the drive upload the
 * whole file, so large vaults (attached documents) are copied less often.
 */
export function liveCopyDelay(bytes: number): number {
  if (bytes < 5 * MB) return 30_000
  if (bytes < 25 * MB) return 2 * 60_000
  return 5 * 60_000
}

export type LiveCopyStatus = {
  enabled: boolean
  lastCopyAt: string | null
  lastPath: string | null
  lastError: string | null
  /** Saved changes are not in the copy yet. */
  waiting: boolean
}

/** Next copy of each vault; kept per vault so switching never drops one. */
const timers = new Map<string, ReturnType<typeof setTimeout>>()
const copying = new Set<string>()
const fileBytes = new Map<string, number>()
/** One copy at a time. */
let chain: Promise<void> = Promise.resolve()

const listeners = new Set<() => void>()
let snapshot: LiveCopyStatus | null = null

function changed(): void {
  snapshot = null
  for (const listener of listeners) listener()
}

export function subscribeLiveCopy(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Status of the active vault. */
export function getLiveCopyStatus(): LiveCopyStatus {
  if (!snapshot) {
    const id = getActiveWorkspaceId()
    const { enabled, lastCopyAt, lastPath, lastError } = loadLiveCopyPref(id)
    snapshot = {
      enabled,
      lastCopyAt,
      lastPath,
      lastError,
      waiting: timers.has(id) || copying.has(id),
    }
  }
  return snapshot
}

function clearTimer(workspaceId: string): void {
  clearTimeout(timers.get(workspaceId))
  timers.delete(workspaceId)
}

function schedule(workspaceId: string, ms: number): void {
  // The first change starts the wait: steady typing cannot postpone the copy.
  if (timers.has(workspaceId)) return
  timers.set(
    workspaceId,
    setTimeout(() => void copyNow(workspaceId), ms),
  )
}

function target(workspaceId: string) {
  return {
    workspaceId,
    folder: loadAutoBackupPref(workspaceId).folder,
    stem: loadLiveCopyPref(workspaceId).stem,
  }
}

async function copy(workspaceId: string): Promise<void> {
  const exists = loadWorkspaceRegistry().workspaces.some(
    (w) => w.id === workspaceId,
  )
  if (!exists || !loadLiveCopyPref(workspaceId).enabled) return
  copying.add(workspaceId)
  changed()
  try {
    const { path, bytes } = await saveLiveCopy(target(workspaceId))
    fileBytes.set(workspaceId, bytes)
    saveLiveCopyPref(
      {
        lastCopyAt: new Date().toISOString(),
        lastPath: path,
        lastError: null,
      },
      workspaceId,
    )
  } catch (err) {
    saveLiveCopyPref({ lastError: errorDetail(err) }, workspaceId)
    schedule(workspaceId, RETRY_MS)
  } finally {
    copying.delete(workspaceId)
    changed()
  }
}

/** Copy without waiting. Never throws: the outcome is in the status. */
export function copyNow(workspaceId = getActiveWorkspaceId()): Promise<void> {
  clearTimer(workspaceId)
  chain = chain.then(() => copy(workspaceId))
  return chain
}

/** Vault opened: catch up with changes a crash or shutdown left uncopied. */
export async function startLiveCopy(): Promise<void> {
  const workspaceId = getActiveWorkspaceId()
  changed()
  if (!isDesktopApp() || !loadLiveCopyPref(workspaceId).enabled) return
  await flushPersist()
  await copyNow(workspaceId)
}

/** Apply the saved settings: copy at once when on, forget the copy when off. */
export async function applyLiveCopySettings(): Promise<void> {
  const workspaceId = getActiveWorkspaceId()
  if (!isDesktopApp()) return
  if (loadLiveCopyPref(workspaceId).enabled) return startLiveCopy()
  clearTimer(workspaceId)
  chain = chain.then(async () => {
    clearTimer(workspaceId)
    saveLiveCopyPref({ lastError: null }, workspaceId)
    await cancelLiveCopy(workspaceId)
    changed()
  })
  return chain
}

subscribeVaultSaved((workspaceId) => {
  if (!isDesktopApp() || !loadLiveCopyPref(workspaceId).enabled) return
  // Lets the desktop side finish the copy if the app quits during the wait.
  void queueLiveCopy(target(workspaceId))
  schedule(workspaceId, liveCopyDelay(fileBytes.get(workspaceId) ?? 0))
  changed()
})
