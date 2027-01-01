import { autoBackupPref, isBackupDue } from '../lib/autoBackupPref'
import { isDesktopApp } from '../lib/desktop'
import { errorDetail } from '../lib/errors'
import { fileStamp, formatLocalDay } from '../lib/formatDate'
import { tr } from '../lib/i18n/tr'
import { saveBackupFile, vaultBackups } from './desktopStore'
import { currentVaultId } from './current'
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

/** The names of the backups made before an import start with it. */
const BEFORE_IMPORT = 'before-import-'
const IMPORTS_KEPT = 3

/** Back up the open vault before an import changes it. Returns the path; null in a browser. */
export async function backUpBeforeImport(): Promise<string | null> {
  if (!isDesktopApp()) return null
  const content = await vaultFileContent()
  const filename = `${BEFORE_IMPORT}${fileStamp()}${vaultFileExtension(content)}`
  return saveBackupFile({
    vaultId: currentVaultId(),
    filename,
    content,
    folder: '',
    prefix: BEFORE_IMPORT,
    keep: IMPORTS_KEPT,
  })
}

/** The copies from before an update or an import are always in the app's own folder. */
const setAside = (prefix: string, wanted: Wanted): Promise<string[]> =>
  vaultBackups({ vaultId: getActiveVaultId(), folder: '', prefix, ...wanted })

/** Every backup of the active vault, encrypted or readable; with `remove`, deletes them. */
export const activeVaultBackups = async (wanted: Wanted): Promise<string[]> => [
  ...(await datedBackups(wanted)),
  ...(await setAside(BEFORE_UPDATE, wanted)),
  ...(await setAside(BEFORE_IMPORT, wanted)),
]

/** How long a backup from before an import keeps its documents. */
const IMPORT_DAYS = 30

/**
 * The day of the oldest backup that must find its documents, or null: the dated
 * ones, and those from before a recent import. The copy from before an update
 * does not count: a document deleted after it can be missing from it.
 */
export async function oldestBackupDay(): Promise<string | null> {
  if (!isDesktopApp()) return null
  const days = async (list: (wanted: Wanted) => Promise<string[]>) => {
    const paths = await Promise.all([true, false].map((encrypted) => list({ encrypted })))
    return paths.flat().map((path) => /-(\d{4}-\d\d-\d\d)[^\\/]*$/.exec(path)?.[1] ?? '')
  }
  const recent = new Date()
  recent.setDate(recent.getDate() - IMPORT_DAYS)
  const from = formatLocalDay(recent)
  const imports = await days((wanted) => setAside(BEFORE_IMPORT, wanted))
  return [...(await days(datedBackups)), ...imports.filter((day) => day >= from)].sort()[0] ?? null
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
