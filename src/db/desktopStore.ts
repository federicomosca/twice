/**
 * What the app asks the desktop side to do with files. The commands are in
 * `src-tauri/src`; a vault is named there by the folder it is in.
 */
import { appendCrashLog } from '../lib/crashLog'
import { invokeDesktop, isDesktopApp } from '../lib/desktop'
import { VaultUnreadableError, errorDetail } from '../lib/errors'
import { workspaceFolderName } from '../lib/workspaces'

/** Run a command. A failure is written in the log and thrown with its reason. */
async function run<T = void>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invokeDesktop<T>(command, args)
  } catch (err) {
    console.error(`TWICE: ${command} failed`, err)
    void appendCrashLog('ERROR', `Tauri ${command}: ${errorDetail(err)}`)
    throw new Error(errorDetail(err))
  }
}

/** The same input, with the name of the vault folder in place of its id. */
const inFolder = <T extends { workspaceId: string }>(input: T): T => ({
  ...input,
  workspaceId: workspaceFolderName(input.workspaceId),
})

/* ---------- Vault files ---------- */

/**
 * Read a vault file. `null` only when there is no file; a file that exists but
 * cannot be read throws, so callers never mistake it for a missing vault.
 */
export async function loadDesktopDbDump(workspaceId: string): Promise<string | null> {
  try {
    return await run<string | null>('load_db_dump', inFolder({ workspaceId }))
  } catch (err) {
    throw new VaultUnreadableError(errorDetail(err))
  }
}

/** Write a vault file. Throws when it was not saved (the old file stays). */
export function saveDesktopDbDump(data: string, workspaceId: string): Promise<void> {
  return run('save_db_dump', inFolder({ data, workspaceId }))
}

/** Remove the folder of a vault. */
export function deleteDesktopVault(workspaceId: string): Promise<void> {
  return run('delete_db_dump', inFolder({ workspaceId }))
}

export async function getDesktopDataDir(): Promise<string | null> {
  if (!isDesktopApp()) return null
  return run<string>('get_data_dir').catch(() => null)
}

/** Folder holding the file of one vault (see `workspace_dump_path` in Rust). */
export async function getDesktopVaultDir(workspaceId: string): Promise<string | null> {
  const dir = await getDesktopDataDir()
  if (!dir) return null
  const sep = dir.includes('\\') ? '\\' : '/'
  return [dir, 'workspaces', workspaceFolderName(workspaceId)].join(sep)
}

/** Tell the desktop side when to ask for a lock; 0 minutes = never. */
export function setAutoLock(onWindowsLock: boolean, idleMinutes: number): Promise<void> {
  return invokeDesktop('set_auto_lock', { onWindowsLock, idleMinutes })
}

/* ---------- Exports, backups and copies ---------- */

/** Save a file in Downloads; returns its path. */
export function saveExportFile(filename: string, content: string): Promise<string> {
  return run<string>('save_export_file', { filename, content })
}

export function saveExportBytes(filename: string, bytes: Uint8Array): Promise<string> {
  return run<string>('save_export_bytes', { filename, content: Array.from(bytes) })
}

/**
 * Write a backup of a vault and delete the older ones, keeping the `keep` newest
 * whose name starts with `prefix`. No `folder` = the app's own. Returns the path.
 */
export function saveBackupFile(input: {
  workspaceId: string
  filename: string
  content: string
  folder: string
  prefix: string
  keep: number
}): Promise<string> {
  return run<string>('save_backup_file', inFolder(input))
}

/** Dated backups of a vault; with `remove`, delete them. Returns their paths. */
export function vaultBackups(input: {
  workspaceId: string
  folder: string
  prefix: string
  encrypted: boolean
  keepPath?: string
  remove?: boolean
}): Promise<string[]> {
  return invokeDesktop<string[]>('vault_backups', {
    ...inFolder(input),
    keepPath: input.keepPath ?? '',
    remove: input.remove ?? false,
  })
}

export type LiveCopyTarget = {
  workspaceId: string
  folder: string
  /** File name without extension. */
  stem: string
}

/** Copy the saved vault file to `folder`, replacing the previous live copy. */
export function saveLiveCopy(target: LiveCopyTarget): Promise<{ path: string; bytes: number }> {
  return run('save_live_copy', inFolder(target))
}

/** Make sure the copy is written on quit if it has not been by then. */
export function queueLiveCopy(target: LiveCopyTarget): Promise<void> {
  return run('queue_live_copy', inFolder(target)).catch(() => {})
}

/** Forget a queued live copy. The file already written stays. */
export function cancelLiveCopy(workspaceId: string): Promise<void> {
  return run('cancel_live_copy', inFolder({ workspaceId })).catch(() => {})
}

/** Hand over the team dashboard page; it is also written if the app quits. */
export function queueDashboard(page: {
  workspaceId: string
  folder: string
  filename: string
  content: string
}): Promise<void> {
  return invokeDesktop('queue_dashboard', inFolder(page))
}

/** Write the queued page. Returns its path, or null when nothing is queued. */
export function writeDashboard(workspaceId: string): Promise<string | null> {
  return run<string | null>('write_dashboard', inFolder({ workspaceId }))
}

/** Delete a page written earlier and drop the queued one. */
export function removeDashboard(workspaceId: string, path: string): Promise<void> {
  return invokeDesktop('remove_dashboard', inFolder({ workspaceId, path }))
}

/* ---------- Folders, links and documents ---------- */

export type FolderState = 'ok' | 'missing' | 'file' | 'relative'

export function getFolderState(path: string): Promise<FolderState> {
  return invokeDesktop<FolderState>('folder_state', { path })
}

export function createFolder(path: string): Promise<void> {
  return invokeDesktop('create_folder', { path })
}

/** Normalize a pasted local path before shell/Explorer open. */
function normalizeLocalPath(raw: string): string {
  let s = raw.trim()
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    s = s.slice(1, -1).trim()
  }
  if (s.toLowerCase().startsWith('file:')) {
    try {
      const url = new URL(s)
      // URL.pathname is percent-decoded; on Windows leading /C:/ → C:/
      s = decodeURIComponent(url.pathname)
      if (/^\/[A-Za-z]:\//.test(s)) s = s.slice(1)
      if (url.hostname) s = `\\\\${url.hostname}${s.replace(/\//g, '\\')}`
    } catch {
      // keep trimmed input
    }
  }
  return s
}

/** Show a file or folder in Explorer. Nothing in a browser. */
export async function revealInFolder(path: string): Promise<void> {
  const normalized = normalizeLocalPath(path)
  if (!isDesktopApp() || !normalized) return
  await run('reveal_path', { path: normalized })
}

/** Open an address in the user's browser. */
export async function openExternalUrl(url: string): Promise<void> {
  const href = url.trim()
  if (!href) return
  if (isDesktopApp()) await run('open_url', { url: href })
  else window.open(href, '_blank', 'noopener,noreferrer')
}

/**
 * Open a document with its program, from a temporary copy. A file that would run
 * is shown in its folder instead: returns whether it was opened.
 */
export function openVaultDocument(input: {
  filename: string
  contentB64: string
  docId: string
}): Promise<boolean> {
  return run<boolean>('open_vault_document', input)
}

/** Remove the temporary copies of the documents opened. */
export async function clearOpenedDocuments(): Promise<void> {
  if (isDesktopApp()) await invokeDesktop('clear_opened_documents')
}
