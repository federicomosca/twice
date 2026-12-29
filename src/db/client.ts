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
  DEFAULT_WORKSPACE_ID,
  browserVaultKeys,
  getActiveWorkspaceId,
  loadWorkspaceRegistry,
  removeBrowserVault,
  vaultStorageKey,
} from '../lib/workspaces'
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
  isDesktopApp,
  loadDesktopDbDump,
  saveBackupFile,
  saveDesktopDbDump,
} from './desktopStore'
import { loadAutoBackupPref } from '../lib/autoBackupPref'
import { VaultUnreadableError, errorDetail } from '../lib/vaultErrors'
import { seedDatabase } from './seed'
import { createTables, upgradeVault } from './upgrade'
import { tr } from '../lib/i18n/tr'

/**
 * Active vault localStorage key (workspace-scoped).
 * Legacy single-key `twice.sqlite.v5` is still read once for the default workspace.
 */
export function getStorageKey(workspaceId = getActiveWorkspaceId()): string {
  return vaultStorageKey(workspaceId)
}


let SQL: SqlJsStatic | null = null
let db: Database | null = null
let activeVaultId: string | null = null
/** Serializes the writes (incl. async AES-GCM). */
let persistChain: Promise<void> = Promise.resolve()
/** Encrypted dump waiting for password before openDatabase can finish. */
let pendingLockedDump: { workspaceId: string; ciphertext: string } | null =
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

const vaultSavedListeners = new Set<(workspaceId: string) => void>()

/** Called after each save that reached the disk. */
export function subscribeVaultSaved(
  listener: (workspaceId: string) => void,
): () => void {
  vaultSavedListeners.add(listener)
  return () => vaultSavedListeners.delete(listener)
}

/* ---------- Open, switch and delete a vault ---------- */

export type OpenDatabaseResult = {
  /** First launch: no vault saved yet. Nothing is saved until the user starts. */
  firstLaunch: boolean
  workspaceId: string
  /** Vault is encrypted and no session key — show unlock UI. */
  locked?: boolean
}

export type OpenDatabaseOptions = {
  /** Open this workspace (defaults to registry active id). */
  workspaceId?: string
  /**
   * When no dump exists: wait for `startFirstVault` or an import before saving
   * (true), or save an empty vault right away (false).
   * Default: wait only for the default workspace.
   */
  welcomeIfEmpty?: boolean
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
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
    const bytes = base64ToUint8(b64.replace(/\s+/g, ''))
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
async function loadVaultDump(workspaceId: string): Promise<string | null> {
  const file = isDesktopApp() ? await loadDesktopDbDump(workspaceId) : null
  if (file) return file
  for (const key of browserVaultKeys(workspaceId)) {
    const saved = localStorage.getItem(key)
    if (saved) return saved
  }
  return null
}

function ensureCryptoMetaFromDump(
  workspaceId: string,
  saved: string,
): VaultCryptoMeta | null {
  const existing = loadVaultCryptoMeta(workspaceId)
  if (existing) return existing
  try {
    const meta = metaFromEncryptedBlob(parseEncryptedVaultBlob(saved))
    saveVaultCryptoMeta(workspaceId, meta)
    return meta
  } catch {
    return null
  }
}

async function resolveDumpToPlaintext(
  workspaceId: string,
  saved: string,
): Promise<{ plain: string | null; locked: boolean }> {
  if (!looksLikeEncryptedVault(saved)) {
    return { plain: saved, locked: false }
  }

  ensureCryptoMetaFromDump(workspaceId, saved)

  const session = getSessionKey(workspaceId)
  if (session) {
    try {
      const plain = await decryptEncryptedDump(saved, session)
      return { plain, locked: false }
    } catch {
      clearSessionKey(workspaceId)
    }
  }

  pendingLockedDump = { workspaceId, ciphertext: saved }
  return { plain: null, locked: true }
}

/** Open a saved vault; one from an older version is first set aside as it was. */
function openSavedVault(
  sql: SqlJsStatic,
  workspaceId: string,
  saved: string,
  plain: string,
): Database {
  return openDump(sql, plain, () => {
    if (!isDesktopApp()) return
    const prefix = `${getStorageKey(workspaceId)}-`
    const stamp = new Date().toISOString().slice(0, 19).replace('T', '-').replaceAll(':', '')
    const extension = looksLikeEncryptedVault(saved) ? 'twiceenc.json' : 'b64'
    // Before the first save of the new version. A failure is in the log.
    persistChain = persistChain
      .then(() =>
        saveBackupFile({
          workspaceId,
          filename: `${prefix}${stamp}.${extension}`,
          content: saved,
          folder: '',
          prefix,
          keep: loadAutoBackupPref(workspaceId).keep,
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
  loadWorkspaceRegistry()
  const workspaceId = options.workspaceId ?? getActiveWorkspaceId()
  if (db && activeVaultId === workspaceId) {
    return { firstLaunch, workspaceId }
  }
  if (db) {
    await flushPersist()
    closeDatabaseInMemory()
  }

  SQL = await initSqlJs({ locateFile: () => wasmUrl })
  pendingLockedDump = null

  // Desktop: prefer AppData file (survives updates). Browser: localStorage.
  // These are separate stores — Vite browser data does NOT auto-move into Tauri.
  const saved = await loadVaultDump(workspaceId)
  const welcomeIfEmpty =
    options.welcomeIfEmpty ?? workspaceId === DEFAULT_WORKSPACE_ID

  firstLaunch = false

  if (saved) {
    const { plain, locked } = await resolveDumpToPlaintext(workspaceId, saved)
    if (locked || plain == null) {
      activeVaultId = workspaceId
      return { firstLaunch, workspaceId, locked: true }
    }
    db = openSavedVault(SQL, workspaceId, saved, plain)
    activeVaultId = workspaceId
    persistDatabase()
  } else {
    db = new SQL.Database()
    activeVaultId = workspaceId
    createTables(db)
    if (welcomeIfEmpty) firstLaunch = true
    else persistDatabase()
  }

  return { firstLaunch, workspaceId }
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
 * Persist current vault, then open another workspace vault.
 * New workspaces use an empty schema (no demo seed).
 * Throws, keeping the current vault open, when the current vault cannot be
 * saved (its changes only exist in memory) or the other one cannot be opened.
 */
export async function switchDatabaseWorkspace(
  workspaceId: string,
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
      workspaceId,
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
 * Remove local vault storage for a workspace (browser + desktop).
 * Also clears encryption meta + session key (no recovery without password).
 * Caller must not leave this vault open — switch away first if active.
 */
export async function wipeWorkspaceVault(workspaceId: string): Promise<void> {
  if (activeVaultId === workspaceId) {
    throw new Error(tr('Cannot wipe the open workspace vault; switch away first'))
  }
  await flushPersist()
  removeBrowserVault(workspaceId)
  clearSessionKey(workspaceId)
  clearVaultCryptoMeta(workspaceId)
  if (isDesktopApp()) {
    await deleteDesktopVault(workspaceId)
  }
}

/** True when the workspace vault has at-rest encryption enabled. */
export function isWorkspaceEncrypted(workspaceId: string): boolean {
  return isVaultEncryptionEnabled(workspaceId)
}

/**
 * Verify encryption password for a workspace (delete gate).
 * Returns false on wrong password; throws if the vault is not encrypted.
 */
export async function verifyWorkspacePassword(
  workspaceId: string,
  password: string,
): Promise<boolean> {
  const meta = loadVaultCryptoMeta(workspaceId)
  if (!meta) throw new Error(tr('Vault is not encrypted'))
  const key = await unlockWithPassword(password, meta)
  return key != null
}

/**
 * One row of a vault that is not the open one, read from a throwaway copy in
 * memory. Nothing is migrated or written back.
 */
export async function readVaultRow(
  workspaceId: string,
  sql: string,
  password?: string,
): Promise<Record<string, SqlValue> | null> {
  const saved = await loadVaultDump(workspaceId)
  if (!saved) throw new Error(tr('That vault has not been saved yet'))
  let plain = saved
  if (looksLikeEncryptedVault(saved)) {
    let key = getSessionKey(workspaceId)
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
  workspaceId: string,
  payload: string,
): Promise<void> {
  if (isDesktopApp()) {
    await saveDesktopDbDump(payload, workspaceId)
    // Older versions kept a second copy here, readable even for a vault that
    // was encrypted later.
    removeBrowserVault(workspaceId)
  } else {
    localStorage.setItem(vaultStorageKey(workspaceId), payload)
  }
}

/** Queue one write and record whether it reached the disk. */
function queuePersist(
  workspaceId: string,
  buildPayload: () => string | Promise<string>,
): void {
  persistChain = persistChain
    .then(async () => writeVaultDump(workspaceId, await buildPayload()))
    .then(() => {
      setPersistError(null)
      for (const listener of vaultSavedListeners) listener(workspaceId)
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
  const workspaceId = activeVaultId ?? getActiveWorkspaceId()
  let plain: string
  try {
    plain = exportDatabaseBase64()
  } catch (err) {
    setPersistError(errorDetail(err))
    return
  }
  const key = getSessionKey(workspaceId)
  const meta = loadVaultCryptoMeta(workspaceId)

  queuePersist(workspaceId, () =>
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
  return uint8ToBase64(db.export())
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
  const workspaceId = activeVaultId ?? getActiveWorkspaceId()
  const stamp = new Date().toISOString().slice(0, 10)
  const plain = exportDatabaseBase64()
  const key = getSessionKey(workspaceId)
  const meta = loadVaultCryptoMeta(workspaceId)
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
  const workspaceId = activeVaultId ?? getActiveWorkspaceId()
  return isVaultEncryptionEnabled(workspaceId)
}

/** Unlock a locked vault with the password (launch / workspace switch). */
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
  saveVaultCryptoMeta(pending.workspaceId, meta)
  setSessionKey(pending.workspaceId, key)
  const plain = await decryptEncryptedDump(pending.ciphertext, key)

  if (!SQL) SQL = await initSqlJs({ locateFile: () => wasmUrl })
  const opened = openSavedVault(SQL, pending.workspaceId, pending.ciphertext, plain)
  pendingLockedDump = null
  if (db) {
    try {
      db.close()
    } catch {
      /* ignore */
    }
  }
  activeVaultId = pending.workspaceId
  db = opened
  persistDatabase()
  if (meta.iterations < PBKDF2_ITERATIONS) {
    // Encrypted by an older version. On failure the current key stays, and the
    // next unlock tries again.
    await saveWithCrypto(await createCryptoFromPassword(password)).catch(() => {})
  }
  return {
    firstLaunch: false,
    workspaceId: pending.workspaceId,
    locked: false,
  }
}

type VaultCrypto = { meta: VaultCryptoMeta; key: CryptoKey }

function setVaultCrypto(workspaceId: string, next: VaultCrypto | null): void {
  if (next) {
    saveVaultCryptoMeta(workspaceId, next.meta)
    setSessionKey(workspaceId, next.key)
  } else {
    clearVaultCryptoMeta(workspaceId)
    clearSessionKey(workspaceId)
  }
}

/**
 * Save the open vault with another key, or in clear with null. When that fails
 * the file and the key stay as they were, and it throws the reason.
 */
async function saveWithCrypto(next: VaultCrypto | null): Promise<void> {
  const workspaceId = activeVaultId ?? getActiveWorkspaceId()
  const meta = loadVaultCryptoMeta(workspaceId)
  const key = getSessionKey(workspaceId)
  setVaultCrypto(workspaceId, next)
  persistDatabase()
  await flushPersist()
  if (!persistError) return
  const reason = persistError
  setVaultCrypto(workspaceId, meta && key ? { meta, key } : null)
  persistDatabase()
  await flushPersist()
  throw new Error(reason)
}

/** Throws unless `password` opens the open vault. */
async function checkVaultPassword(password: string): Promise<void> {
  if (!db) throw new Error(tr('Database not initialized'))
  const workspaceId = activeVaultId ?? getActiveWorkspaceId()
  if (!(await verifyWorkspacePassword(workspaceId, password))) {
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
 * After a successful encrypted import, the workspace stays encrypted.
 */
export async function loadDatabaseFromImportText(
  text: string,
  password?: string,
): Promise<{ encrypted: boolean }> {
  if (!SQL) throw new Error(tr('sql.js not loaded'))
  const workspaceId = activeVaultId ?? getActiveWorkspaceId()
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
    saveVaultCryptoMeta(workspaceId, meta)
    setSessionKey(workspaceId, key)
    persistDatabase()
    await flushPersist()
    return { encrypted: true }
  }

  loadDatabaseFromBase64(trimmed)
  // If this workspace was encrypted, keep encrypting new plaintext import.
  if (isVaultEncryptionEnabled(workspaceId) && getSessionKey(workspaceId)) {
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
