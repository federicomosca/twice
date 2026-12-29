/**
 * Encryption of a vault: WebCrypto, PBKDF2-SHA256 and AES-GCM-256. Only the salt
 * and a verifier are stored, never the password; the key stays in memory.
 */
import { fromBase64, toBase64 } from '../lib/base64'
import { tr } from '../lib/i18n/tr'

export type Bytes = Uint8Array<ArrayBuffer>

// In every encrypted vault already saved: never change them.
const VAULT_ENC_MAGIC = 'MTCOENC1'
const VERIFIER_PLAINTEXT = 'mtco-vault-ok'

/** OWASP's advice for SHA-256; vaults with fewer are upgraded when unlocked. */
export const PBKDF2_ITERATIONS = 600_000
/** A file asking for more would only freeze the app. */
const MAX_ITERATIONS = 10_000_000

/** What tells whether a password is right, kept on this computer for each vault. */
type VaultCryptoMeta = {
  version: 1
  kdf: 'pbkdf2-sha256'
  iterations: number
  saltB64: string
  verifierIvB64: string
  verifierCtB64: string
}

export type VaultCrypto = { meta: VaultCryptoMeta; key: CryptoKey }

/** An encrypted vault file. */
type EncryptedVaultBlob = {
  magic: typeof VAULT_ENC_MAGIC
  version: 1
  kdf: 'pbkdf2-sha256'
  iterations: number
  salt: string
  verifierIv: string
  verifierCt: string
  iv: string
  ciphertext: string
}

/* ---------- What encrypts each vault ---------- */

/** With the key, so in memory only; the rest is also in the storage. */
const unlocked = new Map<string, VaultCrypto>()

const storageKey = (vaultId: string) => `twice.vault.${vaultId}.crypto.v1`

/** What encrypts the vault; null when it has no password, or it was not given yet. */
export function getVaultCrypto(vaultId: string): VaultCrypto | null {
  return unlocked.get(vaultId) ?? null
}

export function forgetKey(vaultId: string): void {
  unlocked.delete(vaultId)
}

/** Null when the vault is not encrypted. */
export function loadVaultCryptoMeta(vaultId: string): VaultCryptoMeta | null {
  const open = unlocked.get(vaultId)
  if (open) return open.meta
  try {
    const data = JSON.parse(localStorage.getItem(storageKey(vaultId)) ?? 'null') as VaultCryptoMeta | null
    const valid =
      data?.version === 1 &&
      data.kdf === 'pbkdf2-sha256' &&
      typeof data.iterations === 'number' &&
      [data.saltB64, data.verifierIvB64, data.verifierCtB64].every((x) => typeof x === 'string')
    return valid ? data : null
  } catch {
    return null
  }
}

/** From now on the vault is encrypted with this key; not at all with null. */
export function setVaultCrypto(vaultId: string, next: VaultCrypto | null): void {
  if (next) {
    localStorage.setItem(storageKey(vaultId), JSON.stringify(next.meta))
    unlocked.set(vaultId, next)
  } else {
    localStorage.removeItem(storageKey(vaultId))
    unlocked.delete(vaultId)
  }
}

/** An encrypted file whose vault is not known as encrypted here: note that it is. */
export function rememberCryptoOf(vaultId: string, saved: string): void {
  if (loadVaultCryptoMeta(vaultId)) return
  try {
    localStorage.setItem(storageKey(vaultId), JSON.stringify(metaOf(parseEncryptedVaultBlob(saved))))
  } catch {
    // Unlocking says what is wrong with the file.
  }
}

/* ---------- The file ---------- */

export function looksLikeEncryptedVault(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed.startsWith('{')) return false
  try {
    const data = JSON.parse(trimmed) as Partial<EncryptedVaultBlob>
    return data.magic === VAULT_ENC_MAGIC && data.version === 1
  } catch {
    return false
  }
}

export function parseEncryptedVaultBlob(text: string): EncryptedVaultBlob {
  const data = JSON.parse(text.trim()) as EncryptedVaultBlob
  const { salt, verifierIv, verifierCt, iv, ciphertext } = data
  if (
    data.magic !== VAULT_ENC_MAGIC ||
    data.version !== 1 ||
    data.kdf !== 'pbkdf2-sha256' ||
    !Number.isInteger(data.iterations) ||
    data.iterations < 1 ||
    data.iterations > MAX_ITERATIONS ||
    [salt, verifierIv, verifierCt, iv, ciphertext].some((x) => typeof x !== 'string')
  ) {
    throw new Error(tr('Invalid encrypted vault file'))
  }
  return data
}

const metaOf = (blob: EncryptedVaultBlob): VaultCryptoMeta => ({
  version: 1,
  kdf: 'pbkdf2-sha256',
  iterations: blob.iterations,
  saltB64: blob.salt,
  verifierIvB64: blob.verifierIv,
  verifierCtB64: blob.verifierCt,
})

export async function encryptPlainDump(plain: string, { key, meta }: VaultCrypto): Promise<string> {
  const { iv, ct } = await encrypt(key, plain)
  const blob: EncryptedVaultBlob = {
    magic: VAULT_ENC_MAGIC,
    version: 1,
    kdf: 'pbkdf2-sha256',
    iterations: meta.iterations,
    salt: meta.saltB64,
    verifierIv: meta.verifierIvB64,
    verifierCt: meta.verifierCtB64,
    iv,
    ciphertext: ct,
  }
  return JSON.stringify(blob)
}

export function decryptEncryptedDump(text: string, key: CryptoKey): Promise<string> {
  const blob = parseEncryptedVaultBlob(text)
  return decrypt(key, blob.iv, blob.ciphertext)
}

/** Open an encrypted file with its password. */
export async function decryptBlobWithPassword(
  text: string,
  password: string,
): Promise<VaultCrypto & { plain: string }> {
  const meta = metaOf(parseEncryptedVaultBlob(text))
  const key = await unlockWithPassword(password, meta)
  if (!key) throw new Error(tr('Wrong password'))
  return { plain: await decryptEncryptedDump(text, key), meta, key }
}

/* ---------- The password ---------- */

/** The key and the rest for a new password. */
export async function createCryptoFromPassword(
  password: string,
  iterations = PBKDF2_ITERATIONS,
): Promise<VaultCrypto> {
  if (!password) throw new Error(tr('Password is required'))
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const key = await deriveKey(password, salt, iterations)
  const verifier = await encrypt(key, VERIFIER_PLAINTEXT)
  return {
    key,
    meta: {
      version: 1,
      kdf: 'pbkdf2-sha256',
      iterations,
      saltB64: toBase64(salt),
      verifierIvB64: verifier.iv,
      verifierCtB64: verifier.ct,
    },
  }
}

/** The key made from the password; null when the password is wrong. */
export async function unlockWithPassword(
  password: string,
  meta: VaultCryptoMeta,
): Promise<CryptoKey | null> {
  if (!password) return null
  try {
    const key = await deriveKey(password, fromBase64(meta.saltB64), meta.iterations)
    const text = await decrypt(key, meta.verifierIvB64, meta.verifierCtB64)
    return text === VERIFIER_PLAINTEXT ? key : null
  } catch {
    return null
  }
}

async function deriveKey(password: string, salt: BufferSource, iterations: number): Promise<CryptoKey> {
  const { subtle } = crypto
  const base = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
  return subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

/* ---------- The files of the documents (see `attachments.ts`) ---------- */

const IV_BYTES = 12

export const newFileKey = () => toBase64(crypto.getRandomValues(new Uint8Array(32)))

const fileKey = (key: string) =>
  crypto.subtle.importKey('raw', fromBase64(key), 'AES-GCM', false, ['encrypt', 'decrypt'])

/** The `iv`, then what is encrypted. */
export async function encryptFile(plain: Bytes, key: string): Promise<Bytes> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await fileKey(key), plain)
  const file = new Uint8Array(IV_BYTES + encrypted.byteLength)
  file.set(iv)
  file.set(new Uint8Array(encrypted), IV_BYTES)
  return file
}

/** Throws when even one byte is not as it was. */
export async function decryptFile(file: Bytes, key: string): Promise<Bytes> {
  const iv = file.subarray(0, IV_BYTES)
  const encrypted = file.subarray(IV_BYTES)
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await fileKey(key), encrypted))
}

export const sha256Of = async (bytes: Bytes): Promise<string> =>
  toBase64(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))

/* ---------- Texts ---------- */

/** The result is base64, with a new `iv` each time. */
async function encrypt(key: CryptoKey, plain: string): Promise<{ iv: string; ct: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plain))
  return { iv: toBase64(iv), ct: toBase64(new Uint8Array(ct)) }
}

async function decrypt(key: CryptoKey, iv: string, ct: string): Promise<string> {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(iv) }, key, fromBase64(ct))
  return new TextDecoder().decode(plain)
}
