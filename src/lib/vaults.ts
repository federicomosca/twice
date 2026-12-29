import { v4 as uuid } from 'uuid'
import { tr } from './i18n/tr'

/** Registry of local vaults. App-level; not inside any vault DB. */
const VAULT_REGISTRY_KEY = 'twice.workspaces.v1'

/** Legacy single-vault localStorage key (pre-multi-vault). */
const LEGACY_STORAGE_KEY = 'twice.sqlite.v5'

export const DEFAULT_VAULT_ID = 'default'
const DEFAULT_VAULT_NAME = 'Vault'

export type VaultMeta = {
  id: string
  name: string
  createdAt: string
}

export type VaultRegistry = {
  version: 1
  activeId: string
  workspaces: VaultMeta[]
}

/** Browser localStorage key for one vault dump. */
export function vaultStorageKey(vaultId: string): string {
  return `twice.vault.${vaultId}.sqlite.v5`
}

function nowIso(): string {
  return new Date().toISOString()
}

function defaultRegistry(): VaultRegistry {
  return {
    version: 1,
    activeId: DEFAULT_VAULT_ID,
    workspaces: [
      {
        id: DEFAULT_VAULT_ID,
        name: DEFAULT_VAULT_NAME,
        createdAt: nowIso(),
      },
    ],
  }
}

function parseRegistry(raw: string | null): VaultRegistry | null {
  if (!raw) return null
  try {
    const data = JSON.parse(raw) as VaultRegistry
    if (
      data?.version !== 1 ||
      !Array.isArray(data.workspaces) ||
      typeof data.activeId !== 'string' ||
      data.workspaces.length === 0
    ) {
      return null
    }
    const cleaned = data.workspaces
      .filter(
        (w) =>
          w &&
          typeof w.id === 'string' &&
          w.id.trim() &&
          typeof w.name === 'string' &&
          w.name.trim(),
      )
      .map((w) => ({
        id: w.id.trim(),
        name: w.name.trim(),
        createdAt:
          typeof w.createdAt === 'string' && w.createdAt
            ? w.createdAt
            : nowIso(),
      }))
    if (cleaned.length === 0) return null
    const activeId = cleaned.some((w) => w.id === data.activeId)
      ? data.activeId
      : cleaned[0]!.id
    return { version: 1, activeId, workspaces: cleaned }
  } catch {
    return null
  }
}

/** Load registry from localStorage, creating the default vault if needed. */
export function loadVaultRegistry(): VaultRegistry {
  const parsed = parseRegistry(localStorage.getItem(VAULT_REGISTRY_KEY))
  if (parsed) return parsed
  const reg = defaultRegistry()
  saveVaultRegistry(reg)
  return reg
}

export function saveVaultRegistry(reg: VaultRegistry): void {
  localStorage.setItem(VAULT_REGISTRY_KEY, JSON.stringify(reg))
}

export function getActiveVaultId(): string {
  return loadVaultRegistry().activeId
}

export function getActiveVault(): VaultMeta {
  const reg = loadVaultRegistry()
  return (
    reg.workspaces.find((w) => w.id === reg.activeId) ?? reg.workspaces[0]!
  )
}

export function listVaults(): VaultMeta[] {
  return [...loadVaultRegistry().workspaces].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  )
}

/** Set active vault id in the registry (does not open the vault). */
export function setActiveVaultId(id: string): VaultRegistry {
  const reg = loadVaultRegistry()
  if (!reg.workspaces.some((w) => w.id === id)) {
    throw new Error(tr('Unknown vault: {0}', id))
  }
  const next = { ...reg, activeId: id }
  saveVaultRegistry(next)
  return next
}

/** Create a new vault entry and make it active. Caller opens the empty vault. */
export function createVault(name: string): VaultMeta {
  const trimmed = name.trim()
  if (!trimmed) throw new Error(tr('Vault name is required'))
  const reg = loadVaultRegistry()
  const meta: VaultMeta = {
    id: uuid(),
    name: trimmed,
    createdAt: nowIso(),
  }
  const next: VaultRegistry = {
    version: 1,
    activeId: meta.id,
    workspaces: [...reg.workspaces, meta],
  }
  saveVaultRegistry(next)
  return meta
}

/** Rename a vault in the registry (vault data unchanged). */
export function renameVault(id: string, name: string): VaultMeta {
  const trimmed = name.trim()
  if (!trimmed) throw new Error(tr('Vault name is required'))
  const reg = loadVaultRegistry()
  const idx = reg.workspaces.findIndex((w) => w.id === id)
  if (idx < 0) throw new Error(tr('Unknown vault: {0}', id))
  const updated: VaultMeta = { ...reg.workspaces[idx]!, name: trimmed }
  const next: VaultRegistry = {
    ...reg,
    workspaces: reg.workspaces.map((w, i) => (i === idx ? updated : w)),
  }
  saveVaultRegistry(next)
  return updated
}

/**
 * Remove a vault from the registry.
 * Refuses if it would leave zero vaults.
 * When deleting the active vault, picks another as `nextActiveId`
 * (caller must switch the open vault before/while wiping).
 */
export function deleteVault(id: string): { nextActiveId: string } {
  const reg = loadVaultRegistry()
  if (reg.workspaces.length <= 1) {
    throw new Error(tr('Cannot delete the last vault'))
  }
  if (!reg.workspaces.some((w) => w.id === id)) {
    throw new Error(tr('Unknown vault: {0}', id))
  }
  const remaining = reg.workspaces.filter((w) => w.id !== id)
  const sorted = [...remaining].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  )
  const nextActiveId =
    reg.activeId === id ? sorted[0]!.id : reg.activeId
  saveVaultRegistry({
    version: 1,
    activeId: nextActiveId,
    workspaces: remaining,
  })
  return { nextActiveId }
}

/** Where the browser storage can hold a vault, current place first. */
export function browserVaultKeys(vaultId: string): string[] {
  const keys = [vaultStorageKey(vaultId)]
  // Before there were several vaults.
  if (vaultId === DEFAULT_VAULT_ID) {
    keys.push(LEGACY_STORAGE_KEY, 'twice.sqlite.v4')
  }
  return keys
}

/** Remove a vault from the browser storage. */
export function removeBrowserVault(vaultId: string): void {
  for (const key of browserVaultKeys(vaultId)) {
    localStorage.removeItem(key)
    // Name of the app before Twice (see migrateLegacyStorage).
    localStorage.removeItem(key.replace(/^twice/, 'mtco'))
  }
}

/** Safe filename slug for desktop folder names (keeps uuid as-is). */
export function vaultFolderName(vaultId: string): string {
  const safe = vaultId.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80)
  // Same rule as the desktop side: “.” and “..” are not folder names.
  if (/^\.+$/.test(safe)) return safe.replaceAll('.', '_')
  return safe || DEFAULT_VAULT_ID
}
