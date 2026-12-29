import { exportVaultFileContent, getStorageKey, isWorkspaceEncrypted } from './client'
import { saveBackupFile, vaultBackups } from './desktopStore'
import { isDesktopApp } from '../lib/desktop'
import {
  isBackupDue,
  autoBackupPref,
} from '../lib/autoBackupPref'
import { getActiveWorkspaceId } from '../lib/workspaces'
import { tr } from '../lib/i18n/tr'
import { errorDetail } from '../lib/errors'

let running = false

function two(n: number): string {
  return String(n).padStart(2, '0')
}

/** `…-2026-12-21.b64` → `…-2026-12-21-143207.b64` (sortable, one per second). */
function stampedName(filename: string): string {
  const ext = filename.endsWith('.twiceenc.json') ? '.twiceenc.json' : '.b64'
  const base = filename.slice(0, filename.length - ext.length)
  const d = new Date()
  return `${base}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}${ext}`
}

/**
 * Back up the active vault now. An encrypted vault is saved encrypted; if its
 * key is not loaded (locked) nothing is written. Records the outcome in the
 * pref. Returns the path written, or null when skipped.
 */
export async function runBackupNow(): Promise<string | null> {
  if (!isDesktopApp()) throw new Error(tr('Automatic backup needs the desktop app'))
  if (running) return null
  running = true
  const workspaceId = getActiveWorkspaceId()
  try {
    const pref = autoBackupPref.load(workspaceId)
    const { filename, content } = await exportVaultFileContent()
    if (isWorkspaceEncrypted(workspaceId) && !filename.endsWith('.twiceenc.json')) {
      throw new Error(tr('Vault is locked — unlock it to back up'))
    }
    const path = await saveBackupFile({
      workspaceId,
      filename: stampedName(filename),
      content,
      folder: pref.folder,
      prefix: `${getStorageKey(workspaceId)}-`,
      keep: pref.keep,
    })
    autoBackupPref.save(
      { lastRunAt: new Date().toISOString(), lastError: null },
      workspaceId,
    )
    return path
  } catch (err) {
    const message = errorDetail(err)
    autoBackupPref.save({ lastError: message }, workspaceId)
    throw err instanceof Error ? err : new Error(message)
  } finally {
    running = false
  }
}

/** Dated backups of the active vault, encrypted or readable. */
export function activeVaultBackups(
  encrypted: boolean,
  options: { keepPath?: string; remove?: boolean } = {},
): Promise<string[]> {
  const workspaceId = getActiveWorkspaceId()
  return vaultBackups({
    workspaceId,
    folder: autoBackupPref.load(workspaceId).folder,
    prefix: `${getStorageKey(workspaceId)}-`,
    encrypted,
    ...options,
  })
}

/** Run a backup if the schedule says it is due. Never throws. */
export async function runBackupIfDue(): Promise<void> {
  if (!isDesktopApp()) return
  const pref = autoBackupPref.load()
  if (!isBackupDue(pref)) return
  try {
    await runBackupNow()
  } catch {
    /* outcome already stored in the pref */
  }
}
