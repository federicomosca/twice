import { v4 as uuid } from 'uuid'
import { tr } from './i18n/tr'

/** Registry of local workspaces (vaults). App-level; not inside any vault DB. */
export const WORKSPACE_REGISTRY_KEY = 'twice.workspaces.v1'

/** Legacy single-vault localStorage key (pre-multi-workspace). */
export const LEGACY_STORAGE_KEY = 'twice.sqlite.v5'

export const DEFAULT_WORKSPACE_ID = 'default'
export const DEFAULT_WORKSPACE_NAME = 'Vault'

export type WorkspaceMeta = {
  id: string
  name: string
  createdAt: string
}

export type WorkspaceRegistry = {
  version: 1
  activeId: string
  workspaces: WorkspaceMeta[]
}

/** Browser localStorage key for one workspace vault dump. */
export function vaultStorageKey(workspaceId: string): string {
  return `twice.vault.${workspaceId}.sqlite.v5`
}

function nowIso(): string {
  return new Date().toISOString()
}

function defaultRegistry(): WorkspaceRegistry {
  return {
    version: 1,
    activeId: DEFAULT_WORKSPACE_ID,
    workspaces: [
      {
        id: DEFAULT_WORKSPACE_ID,
        name: DEFAULT_WORKSPACE_NAME,
        createdAt: nowIso(),
      },
    ],
  }
}

function parseRegistry(raw: string | null): WorkspaceRegistry | null {
  if (!raw) return null
  try {
    const data = JSON.parse(raw) as WorkspaceRegistry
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

/** Load registry from localStorage, creating the default workspace if needed. */
export function loadWorkspaceRegistry(): WorkspaceRegistry {
  const parsed = parseRegistry(localStorage.getItem(WORKSPACE_REGISTRY_KEY))
  if (parsed) return parsed
  const reg = defaultRegistry()
  saveWorkspaceRegistry(reg)
  return reg
}

export function saveWorkspaceRegistry(reg: WorkspaceRegistry): void {
  localStorage.setItem(WORKSPACE_REGISTRY_KEY, JSON.stringify(reg))
}

export function getActiveWorkspaceId(): string {
  return loadWorkspaceRegistry().activeId
}

export function getActiveWorkspace(): WorkspaceMeta {
  const reg = loadWorkspaceRegistry()
  return (
    reg.workspaces.find((w) => w.id === reg.activeId) ?? reg.workspaces[0]!
  )
}

export function listWorkspaces(): WorkspaceMeta[] {
  return [...loadWorkspaceRegistry().workspaces].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  )
}

/** Set active workspace id in the registry (does not open the vault). */
export function setActiveWorkspaceId(id: string): WorkspaceRegistry {
  const reg = loadWorkspaceRegistry()
  if (!reg.workspaces.some((w) => w.id === id)) {
    throw new Error(tr('Unknown workspace: {0}', id))
  }
  const next = { ...reg, activeId: id }
  saveWorkspaceRegistry(next)
  return next
}

/** Create a new workspace entry and make it active. Caller opens the empty vault. */
export function createWorkspace(name: string): WorkspaceMeta {
  const trimmed = name.trim()
  if (!trimmed) throw new Error(tr('Workspace name is required'))
  const reg = loadWorkspaceRegistry()
  const meta: WorkspaceMeta = {
    id: uuid(),
    name: trimmed,
    createdAt: nowIso(),
  }
  const next: WorkspaceRegistry = {
    version: 1,
    activeId: meta.id,
    workspaces: [...reg.workspaces, meta],
  }
  saveWorkspaceRegistry(next)
  return meta
}

/** Rename a workspace in the registry (vault data unchanged). */
export function renameWorkspace(id: string, name: string): WorkspaceMeta {
  const trimmed = name.trim()
  if (!trimmed) throw new Error(tr('Workspace name is required'))
  const reg = loadWorkspaceRegistry()
  const idx = reg.workspaces.findIndex((w) => w.id === id)
  if (idx < 0) throw new Error(tr('Unknown workspace: {0}', id))
  const updated: WorkspaceMeta = { ...reg.workspaces[idx]!, name: trimmed }
  const next: WorkspaceRegistry = {
    ...reg,
    workspaces: reg.workspaces.map((w, i) => (i === idx ? updated : w)),
  }
  saveWorkspaceRegistry(next)
  return updated
}

/**
 * Remove a workspace from the registry.
 * Refuses if it would leave zero workspaces.
 * When deleting the active workspace, picks another as `nextActiveId`
 * (caller must switch the open vault before/while wiping).
 */
export function deleteWorkspace(id: string): { nextActiveId: string } {
  const reg = loadWorkspaceRegistry()
  if (reg.workspaces.length <= 1) {
    throw new Error(tr('Cannot delete the last vault'))
  }
  if (!reg.workspaces.some((w) => w.id === id)) {
    throw new Error(tr('Unknown workspace: {0}', id))
  }
  const remaining = reg.workspaces.filter((w) => w.id !== id)
  const sorted = [...remaining].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  )
  const nextActiveId =
    reg.activeId === id ? sorted[0]!.id : reg.activeId
  saveWorkspaceRegistry({
    version: 1,
    activeId: nextActiveId,
    workspaces: remaining,
  })
  return { nextActiveId }
}

/** Where the browser storage can hold a vault, current place first. */
export function browserVaultKeys(workspaceId: string): string[] {
  const keys = [vaultStorageKey(workspaceId)]
  // Before there were several vaults.
  if (workspaceId === DEFAULT_WORKSPACE_ID) {
    keys.push(LEGACY_STORAGE_KEY, 'twice.sqlite.v4')
  }
  return keys
}

/** Remove a vault from the browser storage. */
export function removeBrowserVault(workspaceId: string): void {
  for (const key of browserVaultKeys(workspaceId)) {
    localStorage.removeItem(key)
    // Name of the app before Twice (see migrateLegacyStorage).
    localStorage.removeItem(key.replace(/^twice/, 'mtco'))
  }
}

/** Safe filename slug for desktop folder names (keeps uuid as-is). */
export function workspaceFolderName(workspaceId: string): string {
  const safe = workspaceId.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80)
  // Same rule as the desktop side: “.” and “..” are not folder names.
  if (/^\.+$/.test(safe)) return safe.replaceAll('.', '_')
  return safe || DEFAULT_WORKSPACE_ID
}
