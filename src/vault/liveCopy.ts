/**
 * Live copy: shortly after each save, the vault file is mirrored to the folder
 * chosen for backups. The desktop side copies the saved file as it is on disk,
 * so an encrypted vault stays encrypted. Dated backups are separate files.
 */
import { flushPersist, subscribeVaultSaved } from './saveVault'
import { cancelLiveCopy, queueLiveCopy, saveLiveCopy } from './desktopStore'
import { vaultQueue } from './vaultQueue'
import { isDesktopApp } from '../lib/desktop'
import { autoBackupPref } from '../lib/autoBackupPref'
import { liveCopyPref } from '../lib/liveCopyPref'
import { errorDetail } from '../lib/errors'
import { signal } from '../lib/signal'
import { getActiveVaultId, loadVaultRegistry } from './registry'

/** Between a change and its copy: each one makes the drive send the whole file. */
const COPY_DELAY_MS = 30_000
export const RETRY_MS = 60_000

type LiveCopyStatus = {
  enabled: boolean
  lastCopyAt: string | null
  lastPath: string | null
  lastError: string | null
  /** Saved changes are not in the copy yet. */
  waiting: boolean
}

const queue = vaultQueue(copy)
const copying = new Set<string>()

const statusChange = signal()
export const subscribeLiveCopy = statusChange.subscribe
let snapshot: LiveCopyStatus | null = null

function changed(): void {
  snapshot = null
  statusChange.notify()
}

/** Status of the active vault. */
export function getLiveCopyStatus(): LiveCopyStatus {
  if (!snapshot) {
    const id = getActiveVaultId()
    const { enabled, lastCopyAt, lastPath, lastError } = liveCopyPref.load(id)
    snapshot = {
      enabled,
      lastCopyAt,
      lastPath,
      lastError,
      waiting: queue.isWaiting(id) || copying.has(id),
    }
  }
  return snapshot
}

function target(vaultId: string) {
  return {
    vaultId,
    folder: autoBackupPref.load(vaultId).folder,
    stem: liveCopyPref.load(vaultId).stem,
  }
}

async function copy(vaultId: string): Promise<void> {
  const exists = loadVaultRegistry().workspaces.some(
    (w) => w.id === vaultId,
  )
  if (!exists || !liveCopyPref.load(vaultId).enabled) return
  copying.add(vaultId)
  changed()
  try {
    const lastPath = await saveLiveCopy(target(vaultId))
    liveCopyPref.save(
      {
        lastCopyAt: new Date().toISOString(),
        lastPath,
        lastError: null,
      },
      vaultId,
    )
  } catch (err) {
    liveCopyPref.save({ lastError: errorDetail(err) }, vaultId)
    queue.later(vaultId, RETRY_MS)
  } finally {
    copying.delete(vaultId)
    changed()
  }
}

/** Copy without waiting. Never throws: the outcome is in the status. */
export function copyNow(vaultId = getActiveVaultId()): Promise<void> {
  return queue.now(vaultId)
}

/** Vault opened: catch up with changes a crash or shutdown left uncopied. */
export async function startLiveCopy(): Promise<void> {
  const vaultId = getActiveVaultId()
  changed()
  if (!isDesktopApp() || !liveCopyPref.load(vaultId).enabled) return
  await flushPersist()
  await copyNow(vaultId)
}

/** Apply the saved settings: copy at once when on, forget the copy when off. */
export async function applyLiveCopySettings(): Promise<void> {
  const vaultId = getActiveVaultId()
  if (!isDesktopApp()) return
  if (liveCopyPref.load(vaultId).enabled) return startLiveCopy()
  queue.cancel(vaultId)
  return queue.add(async () => {
    // One that failed meanwhile would try again.
    queue.cancel(vaultId)
    liveCopyPref.save({ lastError: null }, vaultId)
    await cancelLiveCopy(vaultId)
    changed()
  })
}

subscribeVaultSaved((vaultId) => {
  if (!isDesktopApp() || !liveCopyPref.load(vaultId).enabled) return
  // Lets the desktop side finish the copy if the app quits during the wait.
  void queueLiveCopy(target(vaultId))
  queue.later(vaultId, COPY_DELAY_MS)
  changed()
})
