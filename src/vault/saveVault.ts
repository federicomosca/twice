/**
 * Saves the open vault: whole, shortly after each change, and encrypted when it
 * has a password.
 */
import { autoBackupPref } from '../lib/autoBackupPref'
import { toBase64 } from '../lib/base64'
import { isDesktopApp } from '../lib/desktop'
import { errorDetail } from '../lib/errors'
import { formatLocalDay, nowIso } from '../lib/formatDate'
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

/** The open vault as a file to keep elsewhere: encrypted, when the vault is. */
export async function exportVaultFileContent(): Promise<{ filename: string; content: string }> {
  const vaultId = currentVaultId()
  const content = await encryptionOf(vaultId)(exportDatabaseBase64())
  const filename = `${vaultStorageKey(vaultId)}-${formatLocalDay()}${vaultFileExtension(content)}`
  return { filename, content }
}

/** Set a vault aside as an older version left it, before the first save of this one. */
export function backUpOldVault(vaultId: string, saved: string): void {
  if (!isDesktopApp()) return
  const prefix = `${vaultStorageKey(vaultId)}-`
  const stamp = nowIso().replace('T', '-').replaceAll(':', '')
  // A failure is in the log.
  writes = writes
    .then(() =>
      saveBackupFile({
        vaultId,
        filename: `${prefix}${stamp}${vaultFileExtension(saved)}`,
        content: saved,
        folder: '',
        prefix,
        keep: autoBackupPref.load(vaultId).keep,
      }),
    )
    .then(() => {}, () => {})
}
