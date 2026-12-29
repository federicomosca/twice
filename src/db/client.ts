/**
 * The open vault: a SQLite database kept in memory by sql.js. It is read from a
 * file (or from the browser storage), saved whole shortly after each change, and
 * encrypted when it has a password. The queries on it are in the other files here.
 */
import initSqlJs, {
  type Database,
  type SqlJsStatic,
  type SqlValue,
} from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import {
  DEFAULT_VAULT_ID,
  browserVaultKeys,
  getActiveVaultId,
  loadVaultRegistry,
  removeBrowserVault,
  vaultStorageKey,
} from '../lib/vaults'
import {
  PBKDF2_ITERATIONS,
  clearSessionKey,
  clearVaultCryptoMeta,
  createCryptoFromPassword,
  decryptBlobWithPassword,
  decryptEncryptedDump,
  encryptPlainDump,
  getSessionKey,
  isVaultEncryptionEnabled,
  loadVaultCryptoMeta,
  looksLikeEncryptedVault,
  metaFromEncryptedBlob,
  parseEncryptedVaultBlob,
  saveVaultCryptoMeta,
  setSessionKey,
  unlockWithPassword,
  type VaultCryptoMeta,
} from '../lib/vaultCrypto'
import {
  deleteDesktopVault,
  loadDesktopDbDump,
  saveBackupFile,
  saveDesktopDbDump,
} from './desktopStore'
import { isDesktopApp } from '../lib/desktop'
import { autoBackupPref } from '../lib/autoBackupPref'
import { VaultUnreadableError, errorDetail } from '../lib/errors'
import { seedDatabase } from './seed'
import { createTables, upgradeVault } from './upgrade'
import { tr } from '../lib/i18n/tr'
import { fromBase64, toBase64 } from '../lib/base64'

/**
 * Active vault localStorage key (vault-scoped).
 * Legacy single-key `twice.sqlite.v5` is still read once for the default vault.
 */
export function getStorageKey(vaultId = getActiveVaultId()): string {
  return vaultStorageKey(vaultId)
}


let SQL: SqlJsStatic | null = null
let db: Database | null = null
let activeVaultId: string | null = null
/** Serializes the writes (incl. async AES-GCM). */
let persistChain: Promise<void> = Promise.resolve()
/** Encrypted dump waiting for password before openDatabase can finish. */
let pendingLockedDump: { vaultId: string; ciphertext: string } | null =
  null

/** Why the last save failed; null when the latest changes are on disk. */
let persistError: string | null = null
const persistErrorListeners = new Set<() => void>()

function setPersistError(next: string | null): void {
  if (persistError === next) return
  persistError = next
  for (const listener of persistErrorListeners) listener()
}

/** Reason the latest changes are not saved, or null when they are. */
export function getPersistError(): string | null {
  return persistError
}

export function subscribePersistError(listener: () => void): () => void {
  persistErrorListeners.add(listener)
  return () => persistErrorListeners.delete(listener)
}

/** Vault whose data `getDatabase` returns; null when none is open. */
export function getOpenVaultId(): string | null {
  return db ? activeVaultId : null
}

const vaultSavedListeners = new Set<(vaultId: string) => void>()

/** Called after each save that reached the disk. */
export function subscribeVaultSaved(
  listener: (vaultId: string) => void,
): () => void {
  vaultSavedListeners.add(listener)
  return () => vaultSavedListeners.delete(listener)
}

/* ---------- Open, switch and delete a vault ---------- */

export type OpenDatabaseResult = {
  /** First launch: no vault saved yet. Nothing is saved until the user starts. */
  firstLaunch: boolean
  vaultId: string
  /** Vault is encrypted and no session key — show unlock UI. */
  locked?: boolean
}

export type OpenDatabaseOptions = {
  /** Open this vault (defaults to registry active id). */
  vaultId?: string
  /**
   * When no dump exists: wait for `startFirstVault` or an import before saving
   * (true), or save an empty vault right away (false).
   * Default: wait only for the default vault.
   */
  welcomeIfEmpty?: boolean
}

/**
 * Open a plaintext dump. Throws before anything else changes when the content
 * is not a readable database, so it can never replace a good vault.
 */
function openDump(
  sql: SqlJsStatic,
  b64: string,
  onUpgrade?: () => void,
): Database {
  let database: Database | null = null
  try {
    const bytes = fromBase64(b64.replace(/\s+/g, ''))
    // sql.js turns an empty buffer into a new, empty database.
    if (bytes.length === 0) throw new Error(tr('the file is empty'))
    database = new sql.Database(bytes)
    // SQLite reads lazily: the first query is what detects a damaged file.
    database.exec('SELECT count(*) FROM sqlite_master')
    if (upgradeVault(sql, database)) onUpgrade?.()
    return database
  } catch (err) {
    database?.close()
    throw new VaultUnreadableError(errorDetail(err))
  }
}

/**
 * The saved vault, or null. On desktop it is a file; the browser storage is read
 * only when there is no file yet, for vaults of versions that kept them there.
 */
async function loadVaultDump(vaultId: string): Promise<string | null> {
  const file = isDesktopApp() ? await loadDesktopDbDump(vaultId) : null
  if (file) return file
  for (const key of browserVaultKeys(vaultId)) {
    const saved = localStorage.getItem(key)
    if (saved) return saved
  }
  return null
}

function ensureCryptoMetaFromDump(
  vaultId: string,
  saved: string,
): VaultCryptoMeta | null {
  const existing = loadVaultCryptoMeta(vaultId)
  if (existing) return existing
  try {
    const meta = metaFromEncryptedBlob(parseEncryptedVaultBlob(saved))
    saveVaultCryptoMeta(vaultId, meta)
    return meta
  } catch {
    return null
  }
}

async function resolveDumpToPlaintext(
  vaultId: string,
  saved: string,
): Promise<{ plain: string | null; locked: boolean }> {
  if (!looksLikeEncryptedVault(saved)) {
    return { plain: saved, locked: false }
  }

  ensureCryptoMetaFromDump(vaultId, saved)

  const session = getSessionKey(vaultId)
  if (session) {
    try {
      const plain = await decryptEncryptedDump(saved, session)
      return { plain, locked: false }
    } catch {
      clearSessionKey(vaultId)
    }
  }

  pendingLockedDump = { vaultId, ciphertext: saved }
  return { plain: null, locked: true }
}

/** Open a saved vault; one from an older version is first set aside as it was. */
function openSavedVault(
  sql: SqlJsStatic,
  vaultId: string,
  saved: string,
  plain: string,
): Database {
  return openDump(sql, plain, () => {
    if (!isDesktopApp()) return
    const prefix = `${getStorageKey(vaultId)}-`
    const stamp = new Date().toISOString().slice(0, 19).replace('T', '-').replaceAll(':', '')
    const extension = looksLikeEncryptedVault(saved) ? 'twiceenc.json' : 'b64'
    // Before the first save of the new version. A failure is in the log.
    persistChain = persistChain
      .then(() =>
        saveBackupFile({
          vaultId,
          filename: `${prefix}${stamp}.${extension}`,
          content: saved,
          folder: '',
          prefix,
          keep: autoBackupPref.load(vaultId).keep,
        }),
      )
      .then(() => {}, () => {})
  })
}

/** The open vault is new and was never saved (see `startFirstVault`). */
let firstLaunch = false

export async function openDatabase(
  options: OpenDatabaseOptions = {},
): Promise<OpenDatabaseResult> {
  loadVaultRegistry()
  const vaultId = options.vaultId ?? getActiveVaultId()
  if (db && activeVaultId === vaultId) {
    return { firstLaunch, vaultId }
  }
  if (db) {
    await flushPersist()
    closeDatabaseInMemory()
  }

  SQL = await initSqlJs({ locateFile: () => wasmUrl })
  pendingLockedDump = null

  // Desktop: prefer AppData file (survives updates). Browser: localStorage.
  // These are separate stores — Vite browser data does NOT auto-move into Tauri.
  const saved = await loadVaultDump(vaultId)
  const welcomeIfEmpty =
    options.welcomeIfEmpty ?? vaultId === DEFAULT_VAULT_ID

  firstLaunch = false

  if (saved) {
    const { plain, locked } = await resolveDumpToPlaintext(vaultId, saved)
    if (locked || plain == null) {
      activeVaultId = vaultId
      return { firstLaunch, vaultId, locked: true }
    }
    db = openSavedVault(SQL, vaultId, saved, plain)
    activeVaultId = vaultId
    persistDatabase()
  } else {
    db = new SQL.Database()
    activeVaultId = vaultId
    createTables(db)
    if (welcomeIfEmpty) firstLaunch = true
    else persistDatabase()
  }

  return { firstLaunch, vaultId }
}

/** First launch: save the new vault, empty or with the fictional sample data. */
export function startFirstVault(withSampleData: boolean): void {
  if (!firstLaunch) return
  if (withSampleData) seedDatabase(getDatabase())
  persistDatabase()
}

/** Close the in-memory DB without wiping persisted vault files. */
function closeDatabaseInMemory(): void {
  if (db) {
    try {
      db.close()
    } catch {
      /* ignore */
    }
  }
  db = null
  activeVaultId = null
}

/**
 * Persist current vault, then open another vault.
 * New vaults use an empty schema (no demo seed).
 * Throws, keeping the current vault open, when the current vault cannot be
 * saved (its changes only exist in memory) or the other one cannot be opened.
 */
export async function switchDatabaseVault(
  vaultId: string,
  options: { welcomeIfEmpty?: boolean } = {},
): Promise<OpenDatabaseResult> {
  if (db) {
    persistDatabase()
    await flushPersist()
    if (persistError) {
      throw new Error(tr('The open vault is not saved yet: {0}', persistError))
    }
  }
  const previous = { db, activeVaultId }
  db = null
  activeVaultId = null
  try {
    const result = await openDatabase({
      vaultId,
      welcomeIfEmpty: options.welcomeIfEmpty ?? false,
    })
    previous.db?.close()
    return result
  } catch (err) {
    db = previous.db
    activeVaultId = previous.activeVaultId
    throw err
  }
}

/**
 * Remove the local storage of a vault (browser + desktop).
 * Also clears encryption meta + session key (no recovery without password).
 * Caller must not leave this vault open — switch away first if active.
 */
export async function wipeVault(vaultId: string): Promise<void> {
  if (activeVaultId === vaultId) {
    throw new Error(tr('Cannot wipe the open vault; switch away first'))
  }
  await flushPersist()
  removeBrowserVault(vaultId)
  clearSessionKey(vaultId)
  clearVaultCryptoMeta(vaultId)
  if (isDesktopApp()) {
    await deleteDesktopVault(vaultId)
  }
}

/** True when the vault has at-rest encryption enabled. */
export function isVaultEncrypted(vaultId: string): boolean {
  return isVaultEncryptionEnabled(vaultId)
}

/**
 * Verify encryption password for a vault (delete gate).
 * Returns false on wrong password; throws if the vault is not encrypted.
 */
export async function verifyVaultPassword(
  vaultId: string,
  password: string,
): Promise<boolean> {
  const meta = loadVaultCryptoMeta(vaultId)
  if (!meta) throw new Error(tr('Vault is not encrypted'))
  const key = await unlockWithPassword(password, meta)
  return key != null
}

/**
 * One row of a vault that is not the open one, read from a throwaway copy in
 * memory. Nothing is migrated or written back.
 */
export async function readVaultRow(
  vaultId: string,
  sql: string,
  password?: string,
): Promise<Record<string, SqlValue> | null> {
  const saved = await loadVaultDump(vaultId)
  if (!saved) throw new Error(tr('That vault has not been saved yet'))
  let plain = saved
  if (looksLikeEncryptedVault(saved)) {
    let key = getSessionKey(vaultId)
    if (!key) {
      if (!password) throw new Error(tr('Password required'))
      const meta = metaFromEncryptedBlob(parseEncryptedVaultBlob(saved))
      key = await unlockWithPassword(password, meta)
      if (!key) throw new Error(tr('Wrong password'))
    }
    plain = await decryptEncryptedDump(saved, key)
  }
  SQL ??= await initSqlJs({ locateFile: () => wasmUrl })
  const database = openDump(SQL, plain)
  try {
    const statement = database.prepare(sql)
    const row = statement.step() ? statement.getAsObject() : null
    statement.free()
    return row
  } finally {
    database.close()
  }
}

export function getDatabase(): Database {
  if (!db) throw new Error(tr('Database not initialized'))
  return db
}

/* ---------- Save ---------- */

async function writeVaultDump(
  vaultId: string,
  payload: string,
): Promise<void> {
  if (isDesktopApp()) {
    await saveDesktopDbDump(payload, vaultId)
    // Older versions kept a second copy here, readable even for a vault that
    // was encrypted later.
    removeBrowserVault(vaultId)
  } else {
    localStorage.setItem(vaultStorageKey(vaultId), payload)
  }
}

/** Queue one write and record whether it reached the disk. */
function queuePersist(
  vaultId: string,
  buildPayload: () => string | Promise<string>,
): void {
  persistChain = persistChain
    .then(async () => writeVaultDump(vaultId, await buildPayload()))
    .then(() => {
      setPersistError(null)
      for (const listener of vaultSavedListeners) listener(vaultId)
    })
    .catch((err) => {
      console.error('TWICE: vault persist failed', err)
      setPersistError(errorDetail(err))
    })
}

/** A save exports the whole vault: a burst of changes shares one. */
const SAVE_DELAY_MS = 500
let saveTimer: ReturnType<typeof setTimeout> | undefined

/**
 * Save the open vault shortly. `flushPersist` does it at once; a failure is
 * reported through `getPersistError`.
 */
export function persistDatabase(): void {
  if (!db) return
  firstLaunch = false
  clearTimeout(saveTimer)
  saveTimer = setTimeout(saveNow, SAVE_DELAY_MS)
}

function saveNow(): void {
  clearTimeout(saveTimer)
  saveTimer = undefined
  if (!db) return
  const vaultId = activeVaultId ?? getActiveVaultId()
  let plain: string
  try {
    plain = exportDatabaseBase64()
  } catch (err) {
    setPersistError(errorDetail(err))
    return
  }
  const key = getSessionKey(vaultId)
  const meta = loadVaultCryptoMeta(vaultId)

  queuePersist(vaultId, () =>
    key && meta ? encryptPlainDump(plain, key, meta) : plain,
  )
}

/** Save the latest changes now and wait until they are on disk. */
export async function flushPersist(): Promise<void> {
  if (saveTimer !== undefined) saveNow()
  await persistChain
}

/** Raw sql.js dump as base64 — plaintext bytes of the open DB. */
export function exportDatabaseBase64(): string {
  if (!db) throw new Error(tr('Database not initialized'))
  return toBase64(db.export())
}

/**
 * Export for USB / Import. When encryption is on, returns the ciphertext
 * blob (+ header) so the file stays protected at rest.
 */
export async function exportVaultFileContent(): Promise<{
  filename: string
  content: string
}> {
  if (!db) throw new Error(tr('Database not initialized'))
  const vaultId = activeVaultId ?? getActiveVaultId()
  const stamp = new Date().toISOString().slice(0, 10)
  const plain = exportDatabaseBase64()
  const key = getSessionKey(vaultId)
  const meta = loadVaultCryptoMeta(vaultId)
  if (key && meta) {
    const content = await encryptPlainDump(plain, key, meta)
    return {
      filename: `${getStorageKey()}-${stamp}.twiceenc.json`,
      content,
    }
  }
  return {
    filename: `${getStorageKey()}-${stamp}.b64`,
    content: plain,
  }
}

/* ---------- Encryption ---------- */

export function isActiveVaultEncrypted(): boolean {
  const vaultId = activeVaultId ?? getActiveVaultId()
  return isVaultEncryptionEnabled(vaultId)
}

/** Unlock a locked vault with the password (launch / vault switch). */
export async function unlockVaultWithPassword(
  password: string,
): Promise<OpenDatabaseResult> {
  const pending = pendingLockedDump
  if (!pending) throw new Error(tr('No locked vault to unlock'))
  // The file says which password opens it: the stored copy can be ahead of it
  // if the app stopped in the middle of a password change.
  const meta = metaFromEncryptedBlob(
    parseEncryptedVaultBlob(pending.ciphertext),
  )
  const key = await unlockWithPassword(password, meta)
  if (!key) throw new Error(tr('Wrong password'))
  saveVaultCryptoMeta(pending.vaultId, meta)
  setSessionKey(pending.vaultId, key)
  const plain = await decryptEncryptedDump(pending.ciphertext, key)

  if (!SQL) SQL = await initSqlJs({ locateFile: () => wasmUrl })
  const opened = openSavedVault(SQL, pending.vaultId, pending.ciphertext, plain)
  pendingLockedDump = null
  if (db) {
    try {
      db.close()
    } catch {
      /* ignore */
    }
  }
  activeVaultId = pending.vaultId
  db = opened
  persistDatabase()
  if (meta.iterations < PBKDF2_ITERATIONS) {
    // Encrypted by an older version. On failure the current key stays, and the
    // next unlock tries again.
    await saveWithCrypto(await createCryptoFromPassword(password)).catch(() => {})
  }
  return {
    firstLaunch: false,
    vaultId: pending.vaultId,
    locked: false,
  }
}

type VaultCrypto = { meta: VaultCryptoMeta; key: CryptoKey }

function setVaultCrypto(vaultId: string, next: VaultCrypto | null): void {
  if (next) {
    saveVaultCryptoMeta(vaultId, next.meta)
    setSessionKey(vaultId, next.key)
  } else {
    clearVaultCryptoMeta(vaultId)
    clearSessionKey(vaultId)
  }
}

/**
 * Save the open vault with another key, or in clear with null. When that fails
 * the file and the key stay as they were, and it throws the reason.
 */
async function saveWithCrypto(next: VaultCrypto | null): Promise<void> {
  const vaultId = activeVaultId ?? getActiveVaultId()
  const meta = loadVaultCryptoMeta(vaultId)
  const key = getSessionKey(vaultId)
  setVaultCrypto(vaultId, next)
  persistDatabase()
  await flushPersist()
  if (!persistError) return
  const reason = persistError
  setVaultCrypto(vaultId, meta && key ? { meta, key } : null)
  persistDatabase()
  await flushPersist()
  throw new Error(reason)
}

/** Throws unless `password` opens the open vault. */
async function checkVaultPassword(password: string): Promise<void> {
  if (!db) throw new Error(tr('Database not initialized'))
  const vaultId = activeVaultId ?? getActiveVaultId()
  if (!(await verifyVaultPassword(vaultId, password))) {
    throw new Error(tr('Wrong password'))
  }
}

/** Turn on at-rest encryption for the open vault (password never stored). */
export async function enableVaultEncryption(password: string): Promise<void> {
  if (!db) throw new Error(tr('Database not initialized'))
  if (isActiveVaultEncrypted()) {
    throw new Error(tr('Vault is already encrypted'))
  }
  await saveWithCrypto(await createCryptoFromPassword(password))
}

/** Re-encrypt the open vault with a new password, never writing it in clear. */
export async function changeVaultPassword(
  current: string,
  next: string,
): Promise<void> {
  await checkVaultPassword(current)
  try {
    await saveWithCrypto(await createCryptoFromPassword(next))
  } catch (err) {
    throw new Error(tr('Password not changed: {0}', errorDetail(err)))
  }
}

/** Turn off encryption: verify password, then rewrite dump as plaintext. */
export async function disableVaultEncryption(password: string): Promise<void> {
  await checkVaultPassword(password)
  await saveWithCrypto(null)
}

/* ---------- Import ---------- */

/**
 * Replace vault from Import text. Encrypted blobs require a password.
 * After a successful encrypted import, the vault stays encrypted.
 */
export async function loadDatabaseFromImportText(
  text: string,
  password?: string,
): Promise<{ encrypted: boolean }> {
  if (!SQL) throw new Error(tr('sql.js not loaded'))
  const vaultId = activeVaultId ?? getActiveVaultId()
  const trimmed = text.trim()

  if (looksLikeEncryptedVault(trimmed)) {
    if (!password) throw new Error(tr('Password required for encrypted vault'))
    const { plaintextB64, meta, key } = await decryptBlobWithPassword(
      trimmed,
      password,
    )
    const opened = openDump(SQL, plaintextB64)
    if (db) db.close()
    db = opened
    saveVaultCryptoMeta(vaultId, meta)
    setSessionKey(vaultId, key)
    persistDatabase()
    await flushPersist()
    return { encrypted: true }
  }

  loadDatabaseFromBase64(trimmed)
  // If this vault was encrypted, keep encrypting new plaintext import.
  if (isVaultEncryptionEnabled(vaultId) && getSessionKey(vaultId)) {
    persistDatabase()
    await flushPersist()
  }
  return { encrypted: false }
}

/** Replace the open vault with an imported plaintext copy. */
function loadDatabaseFromBase64(b64: string): Database {
  if (!SQL) throw new Error(tr('sql.js not loaded'))
  const opened = openDump(SQL, b64)
  if (db) db.close()
  db = opened
  persistDatabase()
  return db
}
