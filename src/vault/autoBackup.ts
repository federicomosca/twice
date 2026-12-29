import { autoBackupPref, isBackupDue } from '../lib/autoBackupPref'
import { isDesktopApp } from '../lib/desktop'
import { errorDetail } from '../lib/errors'
import { fileStamp } from '../lib/formatDate'
import { tr } from '../lib/i18n/tr'
import { saveBackupFile, vaultBackups } from './desktopStore'
import { getActiveVaultId, vaultStorageKey } from './registry'
import { BEFORE_UPDATE, vaultFileContent, vaultFileExtension } from './saveVault'

let running = false

/** The names of the dated backups start with it; the date follows. */
const datedPrefix = (vaultId: string) => `${vaultStorageKey(vaultId)}-`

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
    const content = await vaultFileContent()
    const prefix = datedPrefix(vaultId)
    const path = await saveBackupFile({
      vaultId,
      filename: `${prefix}${fileStamp()}${vaultFileExtension(content)}`,
      content,
      folder: pref.folder,
      prefix,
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

type Wanted = { encrypted: boolean; keepPath?: string; remove?: boolean }

/** In the app's own folder and in the chosen one. Returns their paths. */
function datedBackups(wanted: Wanted): Promise<string[]> {
  const vaultId = getActiveVaultId()
  const { folder } = autoBackupPref.load(vaultId)
  return vaultBackups({ vaultId, folder, prefix: datedPrefix(vaultId), ...wanted })
}

/** These are always in the app's own folder. */
const setAside = (wanted: Wanted): Promise<string[]> =>
  vaultBackups({ vaultId: getActiveVaultId(), folder: '', prefix: BEFORE_UPDATE, ...wanted })

/** The copies of the active vault from before an update; with `remove`, deletes them. */
export const copiesBeforeUpdate = async (options: { remove?: boolean } = {}): Promise<string[]> => [
  ...(await setAside({ encrypted: true, ...options })),
  ...(await setAside({ encrypted: false, ...options })),
]

/** Every backup of the active vault, encrypted or readable; with `remove`, deletes them. */
export const activeVaultBackups = async (wanted: Wanted): Promise<string[]> => [
  ...(await datedBackups(wanted)),
  ...(await setAside(wanted)),
]

/**
 * The day of the oldest dated backup, or null. The copies from before an update
 * do not count: they have inside all that they need.
 */
export async function oldestBackupDay(): Promise<string | null> {
  if (!isDesktopApp()) return null
  const paths = await Promise.all([true, false].map((encrypted) => datedBackups({ encrypted })))
  const days = paths.flat().map((path) => /-(\d{4}-\d\d-\d\d)[^\\/]*$/.exec(path)?.[1] ?? '')
  return days.sort()[0] ?? null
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
