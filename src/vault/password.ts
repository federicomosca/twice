/**
 * The password of a vault. It is never stored: the key made from it stays in
 * memory while the app is open (see `crypto.ts`).
 */
import { errorDetail } from '../lib/errors'
import { tr } from '../lib/i18n/tr'
import {
  createCryptoFromPassword,
  getSessionKey,
  loadVaultCryptoMeta,
  setVaultCrypto,
  unlockWithPassword,
  type VaultCrypto,
} from './crypto'
import { currentVaultId } from './current'
import { saveVault } from './saveVault'

export function isVaultEncrypted(vaultId = currentVaultId()): boolean {
  return loadVaultCryptoMeta(vaultId) !== null
}

/** Whether `password` opens the vault. Throws if the vault is not encrypted. */
export async function verifyVaultPassword(vaultId: string, password: string): Promise<boolean> {
  const meta = loadVaultCryptoMeta(vaultId)
  if (!meta) throw new Error(tr('Vault is not encrypted'))
  return (await unlockWithPassword(password, meta)) !== null
}

async function checkPassword(password: string): Promise<void> {
  if (!(await verifyVaultPassword(currentVaultId(), password))) {
    throw new Error(tr('Wrong password'))
  }
}

/**
 * Save the open vault with another key, or in clear with null. When that fails
 * the file and the key stay as they were, and it throws the reason.
 */
export async function saveWithCrypto(next: VaultCrypto | null): Promise<void> {
  const vaultId = currentVaultId()
  const meta = loadVaultCryptoMeta(vaultId)
  const key = getSessionKey(vaultId)
  setVaultCrypto(vaultId, next)
  const failure = await saveVault()
  if (failure === null) return
  setVaultCrypto(vaultId, meta && key ? { meta, key } : null)
  await saveVault()
  throw new Error(failure)
}

export async function enableVaultEncryption(password: string): Promise<void> {
  if (isVaultEncrypted()) throw new Error(tr('Vault is already encrypted'))
  await saveWithCrypto(await createCryptoFromPassword(password))
}

/** Encrypt the open vault with a new password, never writing it in clear. */
export async function changeVaultPassword(current: string, next: string): Promise<void> {
  await checkPassword(current)
  try {
    await saveWithCrypto(await createCryptoFromPassword(next))
  } catch (err) {
    throw new Error(tr('Password not changed: {0}', errorDetail(err)))
  }
}

export async function disableVaultEncryption(password: string): Promise<void> {
  await checkPassword(password)
  await saveWithCrypto(null)
}
