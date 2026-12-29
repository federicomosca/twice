import { tr } from './i18n/tr'
/**
 * Local vault at-rest encryption: WebCrypto PBKDF2-SHA256 + AES-GCM-256.
 * (Argon2id is not available in browsers without a heavy WASM dep; PBKDF2 is the light path.)
 * Salt + verifier only are persisted — never the password. Session key stays in memory.
 */

// Format constants of already-encrypted vaults: never rename (the app's old
// name is baked into existing files).
export const VAULT_ENC_MAGIC = 'MTCOENC1' as const
/** OWASP's advice for SHA-256; vaults with fewer are upgraded when unlocked. */
export const PBKDF2_ITERATIONS = 600_000
/** A file asking for more would only freeze the app. */
const MAX_ITERATIONS = 10_000_000
export const VERIFIER_PLAINTEXT = 'mtco-vault-ok'

export type VaultCryptoMeta = {
  version: 1
  kdf: 'pbkdf2-sha256'
  iterations: number
  saltB64: string
  verifierIvB64: string
  verifierCtB64: string
}

/** Portable encrypted dump (Export / at-rest file body). */
export type EncryptedVaultBlob = {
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

const sessionKeys = new Map<string, CryptoKey>()

function cryptoKeyStorage(workspaceId: string): string {
  return `twice.vault.${workspaceId}.crypto.v1`
}

function bytesToB64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function b64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64.replace(/\s+/g, ''))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n)
  crypto.getRandomValues(out)
  return out
}

export function loadVaultCryptoMeta(
  workspaceId: string,
): VaultCryptoMeta | null {
  const raw = localStorage.getItem(cryptoKeyStorage(workspaceId))
  if (!raw) return null
  try {
    const data = JSON.parse(raw) as VaultCryptoMeta
    if (
      data?.version !== 1 ||
      data.kdf !== 'pbkdf2-sha256' ||
      typeof data.iterations !== 'number' ||
      typeof data.saltB64 !== 'string' ||
      typeof data.verifierIvB64 !== 'string' ||
      typeof data.verifierCtB64 !== 'string'
    ) {
      return null
    }
    return data
  } catch {
    return null
  }
}

export function saveVaultCryptoMeta(
  workspaceId: string,
  meta: VaultCryptoMeta,
): void {
  localStorage.setItem(cryptoKeyStorage(workspaceId), JSON.stringify(meta))
}

export function clearVaultCryptoMeta(workspaceId: string): void {
  localStorage.removeItem(cryptoKeyStorage(workspaceId))
}

export function isVaultEncryptionEnabled(workspaceId: string): boolean {
  return loadVaultCryptoMeta(workspaceId) != null
}

export function getSessionKey(workspaceId: string): CryptoKey | null {
  return sessionKeys.get(workspaceId) ?? null
}

export function setSessionKey(workspaceId: string, key: CryptoKey): void {
  sessionKeys.set(workspaceId, key)
}

export function clearSessionKey(workspaceId: string): void {
  sessionKeys.delete(workspaceId)
}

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
  if (
    data.magic !== VAULT_ENC_MAGIC ||
    data.version !== 1 ||
    data.kdf !== 'pbkdf2-sha256' ||
    !Number.isInteger(data.iterations) ||
    data.iterations < 1 ||
    data.iterations > MAX_ITERATIONS ||
    typeof data.salt !== 'string' ||
    typeof data.verifierIv !== 'string' ||
    typeof data.verifierCt !== 'string' ||
    typeof data.iv !== 'string' ||
    typeof data.ciphertext !== 'string'
  ) {
    throw new Error(tr('Invalid encrypted vault file'))
  }
  return data
}

export function metaFromEncryptedBlob(
  blob: EncryptedVaultBlob,
): VaultCryptoMeta {
  return {
    version: 1,
    kdf: 'pbkdf2-sha256',
    iterations: blob.iterations,
    saltB64: blob.salt,
    verifierIvB64: blob.verifierIv,
    verifierCtB64: blob.verifierCt,
  }
}

function asBufferSource(bytes: Uint8Array): BufferSource {
  return bytes as BufferSource
}

async function deriveKey(
  password: string,
  salt: Uint8Array,
  iterations: number,
): Promise<CryptoKey> {
  const enc = new TextEncoder()
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: asBufferSource(salt),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

async function aesGcmEncrypt(
  key: CryptoKey,
  plaintext: Uint8Array,
): Promise<{ ivB64: string; ctB64: string }> {
  const iv = randomBytes(12)
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: asBufferSource(iv) },
    key,
    asBufferSource(plaintext),
  )
  return { ivB64: bytesToB64(iv), ctB64: bytesToB64(new Uint8Array(ct)) }
}

async function aesGcmDecrypt(
  key: CryptoKey,
  ivB64: string,
  ctB64: string,
): Promise<Uint8Array> {
  const iv = b64ToBytes(ivB64)
  const ct = b64ToBytes(ctB64)
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: asBufferSource(iv) },
    key,
    asBufferSource(ct),
  )
  return new Uint8Array(plain)
}

/** Create salt + verifier for a new password; returns meta and session key. */
export async function createCryptoFromPassword(
  password: string,
  iterations = PBKDF2_ITERATIONS,
): Promise<{ meta: VaultCryptoMeta; key: CryptoKey }> {
  if (!password) throw new Error(tr('Password is required'))
  const salt = randomBytes(16)
  const key = await deriveKey(password, salt, iterations)
  const enc = new TextEncoder()
  const ver = await aesGcmEncrypt(key, enc.encode(VERIFIER_PLAINTEXT))
  const meta: VaultCryptoMeta = {
    version: 1,
    kdf: 'pbkdf2-sha256',
    iterations,
    saltB64: bytesToB64(salt),
    verifierIvB64: ver.ivB64,
    verifierCtB64: ver.ctB64,
  }
  return { meta, key }
}

/**
 * Derive key and check verifier. Returns null on wrong password.
 */
export async function unlockWithPassword(
  password: string,
  meta: VaultCryptoMeta,
): Promise<CryptoKey | null> {
  if (!password) return null
  try {
    const key = await deriveKey(
      password,
      b64ToBytes(meta.saltB64),
      meta.iterations,
    )
    const plain = await aesGcmDecrypt(
      key,
      meta.verifierIvB64,
      meta.verifierCtB64,
    )
    const text = new TextDecoder().decode(plain)
    if (text !== VERIFIER_PLAINTEXT) return null
    return key
  } catch {
    return null
  }
}

export async function encryptPlainDump(
  plaintextB64: string,
  key: CryptoKey,
  meta: VaultCryptoMeta,
): Promise<string> {
  const enc = new TextEncoder()
  const { ivB64, ctB64 } = await aesGcmEncrypt(key, enc.encode(plaintextB64))
  const blob: EncryptedVaultBlob = {
    magic: VAULT_ENC_MAGIC,
    version: 1,
    kdf: 'pbkdf2-sha256',
    iterations: meta.iterations,
    salt: meta.saltB64,
    verifierIv: meta.verifierIvB64,
    verifierCt: meta.verifierCtB64,
    iv: ivB64,
    ciphertext: ctB64,
  }
  return JSON.stringify(blob)
}

export async function decryptEncryptedDump(
  text: string,
  key: CryptoKey,
): Promise<string> {
  const blob = parseEncryptedVaultBlob(text)
  const plain = await aesGcmDecrypt(key, blob.iv, blob.ciphertext)
  return new TextDecoder().decode(plain)
}

/** Decrypt an encrypted export/import blob with a password. */
export async function decryptBlobWithPassword(
  text: string,
  password: string,
): Promise<{ plaintextB64: string; meta: VaultCryptoMeta; key: CryptoKey }> {
  const blob = parseEncryptedVaultBlob(text)
  const meta = metaFromEncryptedBlob(blob)
  const key = await unlockWithPassword(password, meta)
  if (!key) throw new Error(tr('Wrong password'))
  const plaintextB64 = await decryptEncryptedDump(text, key)
  return { plaintextB64, meta, key }
}
