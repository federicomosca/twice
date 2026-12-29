/**
 * Saves the open vault: whole, shortly after each change, and encrypted when it
 * has a password.
 */
import { toBase64 } from '../lib/base64'
import { isDesktopApp } from '../lib/desktop'
import { errorDetail } from '../lib/errors'
import { fileStamp } from '../lib/formatDate'
import { tr } from '../lib/i18n/tr'
import { signal } from '../lib/signal'
import { encryptPlainDump, getVaultCrypto, loadVaultCryptoMeta, looksLikeEncryptedVault } from './crypto'
import { currentVaultId, getDatabase, getOpenVault } from './current'
import { saveBackupFile, saveDesktopDbDump } from './desktopStore'
import { removeBrowserVault, vaultStorageKey } from './registry'

/** One write at a time, in order. */
let writes: Promise<void> = Promise.resolve()

/** Why the last save failed; null when the latest changes are on disk. */
let persistError: string | null = null
const persistErrorChange = signal()
export const subscribePersistError = persistErrorChange.subscribe

/** Reason the latest changes are not saved, or null when they are. */
export function getPersistError(): string | null {
  return persistError
}

function setPersistError(next: string | null): void {
  if (persistError === next) return
  persistError = next
  persistErrorChange.notify()
}

const vaultSaved = signal<[vaultId: string]>()
/** Called after each save that reached the disk. */
export const subscribeVaultSaved = vaultSaved.subscribe

/** A save exports the whole vault: a burst of changes shares one. */
const SAVE_DELAY_MS = 500
let saveTimer: ReturnType<typeof setTimeout> | undefined

/**
 * Save the open vault shortly. `flushPersist` does it at once; a failure is
 * reported through `getPersistError`.
 */
export function persistDatabase(): void {
  const vault = getOpenVault()
  if (!vault) return
  vault.firstLaunch = false
  clearTimeout(saveTimer)
  saveTimer = setTimeout(saveNow, SAVE_DELAY_MS)
}

/** Save the latest changes now and wait until they are on disk. */
export async function flushPersist(): Promise<void> {
  if (saveTimer !== undefined) saveNow()
  await writes
}

/** Save the whole vault now, changed or not. Returns why it failed, or null. */
export async function saveVault(): Promise<string | null> {
  persistDatabase()
  await flushPersist()
  return persistError
}

function saveNow(): void {
  clearTimeout(saveTimer)
  saveTimer = undefined
  const vaultId = getOpenVault()?.id
  if (!vaultId) return
  let content: () => string | Promise<string>
  try {
    const encrypt = encryptionOf(vaultId)
    const plain = exportDatabaseBase64()
    content = () => encrypt(plain)
  } catch (err) {
    setPersistError(errorDetail(err))
    return
  }
  writes = writes
    .then(() => setAsideOldVault(vaultId))
    .then(async () => writeVault(vaultId, await content()))
    .then(() => {
      setPersistError(null)
      vaultSaved.notify(vaultId)
    })
    .catch((err) => {
      console.error('TWICE: vault persist failed', err)
      setPersistError(errorDetail(err))
    })
}

async function writeVault(vaultId: string, content: string): Promise<void> {
  if (isDesktopApp()) {
    await saveDesktopDbDump(content, vaultId)
    // Older versions kept a second copy here, readable even for a vault that
    // was encrypted later.
    removeBrowserVault(vaultId)
  } else {
    localStorage.setItem(vaultStorageKey(vaultId), content)
  }
}

/** Encrypts with what the vault has now; a vault without a password stays in clear. */
function encryptionOf(vaultId: string): (plain: string) => string | Promise<string> {
  const crypto = getVaultCrypto(vaultId)
  if (crypto) return (plain) => encryptPlainDump(plain, crypto)
  if (loadVaultCryptoMeta(vaultId)) throw new Error(tr('Vault is locked — unlock it to save'))
  return (plain) => plain
}

/** The open vault as base64, in clear. */
export function exportDatabaseBase64(): string {
  return toBase64(getDatabase().export())
}

/** The ending of a vault file, encrypted or in clear. */
export const vaultFileExtension = (content: string) =>
  looksLikeEncryptedVault(content) ? '.twiceenc.json' : '.b64'

/** The open vault as it goes in a file: encrypted, when it has a password. */
export const vaultFileContent = async (): Promise<string> =>
  encryptionOf(currentVaultId())(exportDatabaseBase64())

/* ---------- Before an update ---------- */

/** The names of the vaults set aside start with it. */
export const BEFORE_UPDATE = 'before-update-'

/** The vaults that an older version saved, as they were, until they are set aside. */
const oldVaults = new Map<string, string>()

/** Set this vault aside before it is saved again: the older version cannot open the new one. */
export function keepOldVault(vaultId: string, saved: string): void {
  if (isDesktopApp()) oldVaults.set(vaultId, saved)
}

/** When it fails the vault is not saved, and the next save tries again. */
async function setAsideOldVault(vaultId: string): Promise<void> {
  const content = oldVaults.get(vaultId)
  if (content === undefined) return
  const filename = `${BEFORE_UPDATE}${fileStamp()}${vaultFileExtension(content)}`
  // Only the user deletes them.
  await saveBackupFile({ vaultId, filename, content, folder: '', prefix: BEFORE_UPDATE, keep: 99 })
  oldVaults.delete(vaultId)
}
