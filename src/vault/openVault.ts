/**
 * Opens a vault: from its file (or, in a browser, from the storage of the
 * browser), asking for the password when it is encrypted.
 */
import initSqlJs, { type Database, type SqlValue } from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import { seedDatabase } from '../db/seed'
import { fromBase64 } from '../lib/base64'
import { isDesktopApp } from '../lib/desktop'
import { VaultUnreadableError, VaultVersionError, errorDetail } from '../lib/errors'
import { tr } from '../lib/i18n/tr'
import { type Added, addToVault, vaultHasRecords } from './addToVault'
import { copyFilesTo, listFiles, missingFiles, receiveFiles, rememberFiles, removeFiles } from './attachments'
import { backUpBeforeImport } from './autoBackup'
import {
  createCryptoFromPassword,
  decryptBlobWithPassword,
  decryptEncryptedDump,
  forgetKey,
  getVaultCrypto,
  hasCurrentKdf,
  looksLikeEncryptedVault,
  rememberCryptoOf,
  setVaultCrypto,
  type VaultCrypto,
} from './crypto'
import { currentVaultId, getDatabase, getOpenVault, setOpenVault } from './current'
import { deleteDesktopVault, loadDesktopDbDump } from './desktopStore'
import { saveWithCrypto } from './password'
import { createVault, DEFAULT_VAULT_ID, getActiveVaultId, vaultStorageKey } from './registry'
import { flushPersist, keepOldVault, persistDatabase, saveVault } from './saveVault'
import { createTables, upgradeVault } from './upgrade'

/** It is loaded once: the library keeps it. */
const sqlJs = () => initSqlJs({ locateFile: () => wasmUrl })

export type OpenDatabaseResult = {
  /** No vault saved yet. Nothing is saved until the user starts. */
  firstLaunch: boolean
  /** Encrypted: `unlockVaultWithPassword` opens it. */
  locked: boolean
}

/** The encrypted vault that waits for its password. */
let locked: { vaultId: string; content: string } | null = null

/**
 * Open a vault in place of the open one. It throws, and the open vault stays,
 * when the other cannot be read or the changes of this one cannot be saved.
 */
export async function openDatabase(vaultId = getActiveVaultId()): Promise<OpenDatabaseResult> {
  const open = getOpenVault()
  if (open?.id === vaultId) return { firstLaunch: open.firstLaunch, locked: false }

  const saved = await loadVaultDump(vaultId)
  const plain = saved === null ? null : await inClear(vaultId, saved)
  const isLocked = saved !== null && plain === null
  // Only the first vault of a new installation waits for the welcome page.
  const firstLaunch = saved === null && open === null && vaultId === DEFAULT_VAULT_ID
  let database: Database | null = null
  if (saved === null) database = await newDatabase()
  else if (plain !== null) database = await openSavedVault(vaultId, saved, plain)

  if (open) {
    const failure = await saveVault()
    if (failure !== null) {
      database?.close()
      throw new Error(tr('The open vault is not saved yet: {0}', failure))
    }
  }
  locked = isLocked ? { vaultId, content: saved } : null
  setOpenVault(database && { id: vaultId, database, firstLaunch })
  if (!firstLaunch) persistDatabase()
  return { firstLaunch, locked: isLocked }
}

/** The saved vault, or null. */
async function loadVaultDump(vaultId: string): Promise<string | null> {
  if (isDesktopApp()) return loadDesktopDbDump(vaultId)
  return localStorage.getItem(vaultStorageKey(vaultId))
}

/** A saved vault in clear, or null when its password is needed. */
async function inClear(vaultId: string, saved: string): Promise<string | null> {
  if (!looksLikeEncryptedVault(saved)) {
    // The file decides: the app can have stopped while a password was being set.
    if (!getVaultCrypto(vaultId)) setVaultCrypto(vaultId, null)
    return saved
  }
  rememberCryptoOf(vaultId, saved)
  const open = getVaultCrypto(vaultId)
  if (!open) return null
  return decryptEncryptedDump(saved, open.key).catch(() => {
    forgetKey(vaultId)
    return null
  })
}

async function newDatabase(): Promise<Database> {
  const database = new (await sqlJs()).Database()
  createTables(database)
  return database
}

/**
 * Open a vault in clear. Throws before anything else changes when the content is
 * not a readable database, so it can never replace a good vault.
 */
async function openDump(plain: string, onUpgrade?: () => void): Promise<Database> {
  const sql = await sqlJs()
  let database: Database | null = null
  try {
    const bytes = fromBase64(plain.replace(/\s+/g, ''))
    // sql.js turns an empty buffer into a new, empty database.
    if (bytes.length === 0) throw new Error(tr('the file is empty'))
    database = new sql.Database(bytes)
    // SQLite reads lazily: the first query is what detects a damaged file.
    database.exec('SELECT count(*) FROM sqlite_master')
    if (upgradeVault(sql, database)) onUpgrade?.()
    return database
  } catch (err) {
    database?.close()
    throw err instanceof VaultVersionError ? err : new VaultUnreadableError(errorDetail(err))
  }
}

const openSavedVault = (vaultId: string, saved: string, plain: string): Promise<Database> =>
  openDump(plain, () => keepOldVault(vaultId, saved))

/** First launch: save the new vault, empty or with the fictional sample data. */
export function startFirstVault(withSampleData: boolean): void {
  if (!getOpenVault()?.firstLaunch) return
  if (withSampleData) seedDatabase(getDatabase())
  persistDatabase()
}

/** Open the vault that `openDatabase` found locked. */
export async function unlockVaultWithPassword(password: string): Promise<void> {
  if (!locked) throw new Error(tr('No locked vault to unlock'))
  const { vaultId, content } = locked
  // The file says which password opens it: the stored copy can be ahead of it
  // if the app stopped in the middle of a password change.
  const { plain, meta, key } = await decryptBlobWithPassword(content, password)
  const database = await openSavedVault(vaultId, content, plain)
  setVaultCrypto(vaultId, { meta, key })
  setOpenVault({ id: vaultId, database, firstLaunch: false })
  locked = null
  persistDatabase()
  if (!hasCurrentKdf(meta)) {
    // The key was made in another way. On failure the current key stays, and the
    // next unlock tries again.
    await saveWithCrypto(await createCryptoFromPassword(password)).catch(() => {})
  }
}

/** `attachments`: by id, encrypted as they were. */
export type VaultFile = { text: string; attachments?: Map<string, Blob> }

/** The vault in a file, beside the open one. An encrypted file needs its password. */
async function openVaultFile(
  { text }: VaultFile,
  password?: string,
): Promise<{ database: Database; encryption: VaultCrypto | null }> {
  if (!looksLikeEncryptedVault(text)) return { database: await openDump(text), encryption: null }
  if (!password) throw new Error(tr('Password required for encrypted vault'))
  const { plain, meta, key } = await decryptBlobWithPassword(text, password)
  return { database: await openDump(plain), encryption: { meta, key } }
}

/** `backup`: the path of the open vault as it was, when it had records. */
type Imported = { encrypted: boolean; backup: string | null }

/**
 * Replace the content of the open vault with an exported file. An encrypted file
 * leaves the vault encrypted with its password.
 */
export async function importVault(file: VaultFile, password?: string): Promise<Imported> {
  const vaultId = currentVaultId()
  const { database, encryption } = await openVaultFile(file, password)
  let backup: string | null
  try {
    backup = vaultHasRecords() ? await backUpBeforeImport() : null
    // The open vault stays until every file is in its place.
    await receiveFiles(vaultId, database, file.attachments)
  } catch (err) {
    database.close()
    throw err
  }
  const before = listFiles()
  if (encryption) setVaultCrypto(vaultId, encryption)
  setOpenVault({ id: vaultId, database, firstLaunch: false })
  rememberFiles(before)
  await saveVault()
  return { encrypted: encryption !== null, backup }
}

/**
 * Make a new vault with an exported file, and open it. The open vault does not
 * change. After an error there is no new vault.
 */
export async function importAsNewVault(
  file: VaultFile,
  name: string,
  password?: string,
): Promise<Imported> {
  const vaultId = crypto.randomUUID()
  const { database, encryption } = await openVaultFile(file, password)
  try {
    await receiveFiles(vaultId, database, file.attachments)
    // A backup of the open vault comes without its documents.
    await copyFilesTo(vaultId, database, file.attachments)
    const failure = await saveVault()
    if (failure !== null) throw new Error(tr('The open vault is not saved yet: {0}', failure))
    createVault(name, vaultId)
  } catch (err) {
    database.close()
    await wipeVault(vaultId).catch(() => {})
    throw err
  }
  if (encryption) setVaultCrypto(vaultId, encryption)
  setOpenVault({ id: vaultId, database, firstLaunch: false })
  await saveVault()
  return { encrypted: encryption !== null, backup: null }
}

/** Add the records of an exported file to the open vault, which keeps its password. */
export async function addVaultFile(
  file: VaultFile,
  password?: string,
): Promise<{ added: Added; backup: string | null }> {
  const vault = getOpenVault()
  const { database } = await openVaultFile(file, password)
  try {
    const backup = await backUpBeforeImport()
    // A file that is already here is not written again.
    const missing = await missingFiles([...(file.attachments?.keys() ?? [])])
    const files = [...(file.attachments ?? [])].filter(([id]) => missing.has(id))
    await receiveFiles(currentVaultId(), database, new Map(files))
    // Locked, or another one opened, while the files were written.
    if (getOpenVault() !== vault) throw new Error(tr('The vault was closed during the import'))
    let added: Added
    try {
      added = addToVault(database)
    } catch (err) {
      await removeFiles(files.map(([id]) => id)).catch(() => {})
      throw err
    }
    await saveVault()
    return { added, backup }
  } finally {
    database.close()
  }
}

/**
 * One row of a vault that is not the open one, read from a throwaway copy in
 * memory. Nothing is written back.
 */
export async function readVaultRow(
  vaultId: string,
  sql: string,
  password?: string,
): Promise<Record<string, SqlValue> | null> {
  const saved = await loadVaultDump(vaultId)
  if (!saved) throw new Error(tr('That vault has not been saved yet'))
  let plain = await inClear(vaultId, saved)
  if (plain === null) {
    if (!password) throw new Error(tr('Password required'))
    plain = (await decryptBlobWithPassword(saved, password)).plain
  }
  const database = await openDump(plain)
  try {
    const statement = database.prepare(sql)
    const row = statement.step() ? statement.getAsObject() : null
    statement.free()
    return row
  } finally {
    database.close()
  }
}

/** Delete a vault for good, with what opens it. Another one must be open. */
export async function wipeVault(vaultId: string): Promise<void> {
  if (vaultId === (getOpenVault()?.id ?? locked?.vaultId)) {
    throw new Error(tr('Cannot wipe the open vault; switch away first'))
  }
  await flushPersist()
  setVaultCrypto(vaultId, null)
  if (isDesktopApp()) await deleteDesktopVault(vaultId)
  else localStorage.removeItem(vaultStorageKey(vaultId))
}
