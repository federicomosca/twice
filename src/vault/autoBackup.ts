import { autoBackupPref, isBackupDue } from '../lib/autoBackupPref'
import { isDesktopApp } from '../lib/desktop'
import { errorDetail } from '../lib/errors'
import { formatLocalStamp } from '../lib/formatDate'
import { tr } from '../lib/i18n/tr'
import { saveBackupFile, vaultBackups } from './desktopStore'
import { isVaultEncrypted } from './password'
import { getActiveVaultId, vaultStorageKey } from './registry'
import { exportVaultFileContent } from './saveVault'

let running = false

/** `…-2026-12-21.b64` → `…-2026-12-21-143207.b64` (sortable, one per second). */
function stampedName(filename: string): string {
  const time = formatLocalStamp().slice(11).replaceAll(':', '')
  return filename.replace(/(\.twiceenc\.json|\.b64)$/, `-${time}$1`)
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
  const vaultId = getActiveVaultId()
  try {
    const pref = autoBackupPref.load(vaultId)
    const { filename, content } = await exportVaultFileContent()
    if (isVaultEncrypted(vaultId) && !filename.endsWith('.twiceenc.json')) {
      throw new Error(tr('Vault is locked — unlock it to back up'))
    }
    const path = await saveBackupFile({
      vaultId,
      filename: stampedName(filename),
      content,
      folder: pref.folder,
      prefix: `${vaultStorageKey(vaultId)}-`,
      keep: pref.keep,
    })
    autoBackupPref.save(
      { lastRunAt: new Date().toISOString(), lastError: null },
      vaultId,
    )
    return path
  } catch (err) {
    const message = errorDetail(err)
    autoBackupPref.save({ lastError: message }, vaultId)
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
  const vaultId = getActiveVaultId()
  return vaultBackups({
    vaultId,
    folder: autoBackupPref.load(vaultId).folder,
    prefix: `${vaultStorageKey(vaultId)}-`,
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
