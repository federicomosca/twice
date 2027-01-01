/**
 * What the app asks the desktop side to do with files. The commands are in
 * `src-tauri/src`; a vault is named there by the folder it is in.
 */
import { appendCrashLog } from '../lib/crashLog'
import { invokeDesktop, isDesktopApp, sendBytes } from '../lib/desktop'
import { VaultUnreadableError, errorDetail } from '../lib/errors'
import type { Bytes } from './crypto'
import { vaultFolderName } from './registry'

/** Run a command. A failure is written in the log and thrown with its reason. */
const run = <T = void>(command: string, args?: Record<string, unknown>): Promise<T> =>
  logged(command, invokeDesktop<T>(command, args))

async function logged<T>(command: string, result: Promise<T>): Promise<T> {
  try {
    return await result
  } catch (err) {
    console.error(`TWICE: ${command} failed`, err)
    void appendCrashLog('ERROR', `Tauri ${command}: ${errorDetail(err)}`)
    throw new Error(errorDetail(err))
  }
}

/** The same input, with the name of the vault folder in place of its id. */
const inFolder = <T extends { vaultId: string }>(input: T): T => ({
  ...input,
  vaultId: vaultFolderName(input.vaultId),
})

/* ---------- Vault files ---------- */

/**
 * Read a vault file. `null` only when there is no file; a file that exists but
 * cannot be read throws, so callers never mistake it for a missing vault.
 */
export async function loadDesktopDbDump(vaultId: string): Promise<string | null> {
  try {
    return await run<string | null>('load_db_dump', inFolder({ vaultId }))
  } catch (err) {
    throw new VaultUnreadableError(errorDetail(err))
  }
}

/** Write a vault file. Throws when it was not saved (the old file stays). */
export function saveDesktopDbDump(data: string, vaultId: string): Promise<void> {
  return run('save_db_dump', inFolder({ data, vaultId }))
}

/** Remove the folder of a vault. */
export function deleteDesktopVault(vaultId: string): Promise<void> {
  return run('delete_db_dump', inFolder({ vaultId }))
}

export async function getDesktopDataDir(): Promise<string | null> {
  if (!isDesktopApp()) return null
  return run<string>('get_data_dir').catch(() => null)
}

/** Folder holding the file of one vault (see `vault_folder` in Rust). */
export async function getDesktopVaultDir(vaultId: string): Promise<string | null> {
  const dir = await getDesktopDataDir()
  if (!dir) return null
  const sep = dir.includes('\\') ? '\\' : '/'
  return [dir, 'workspaces', vaultFolderName(vaultId)].join(sep)
}

/** Tell the desktop side when to ask for a lock; 0 minutes = never. */
export function setAutoLock(onWindowsLock: boolean, idleMinutes: number): Promise<void> {
  return invokeDesktop('set_auto_lock', { onWindowsLock, idleMinutes })
}

/* ---------- The files of the documents ---------- */

type Places = {
  vaultId: string
  /** The folder of the backups, when it is not the app's own. */
  chosen: string
}

export function saveAttachment(vaultId: string, fileId: string, content: Bytes): Promise<void> {
  const values = { 'vault-id': vaultFolderName(vaultId), 'file-id': fileId }
  return logged('save_attachment', sendBytes('save_attachment', content, values))
}

/** A file that is missing, or `damaged`, is first put back from a backup. */
export async function loadAttachment(
  input: Places & { fileId: string; damaged: boolean },
): Promise<Bytes> {
  return new Uint8Array(await run<ArrayBuffer>('load_attachment', inFolder(input)))
}

/** Put back the missing ones from the backups. Returns those that are nowhere. */
export function missingAttachments(input: Places & { ids: string[] }): Promise<string[]> {
  return run<string[]>('missing_attachments', inFolder(input))
}

/** Delete them beside the vault and beside its backups. */
export function removeAttachments(input: Places & { ids: string[] }): Promise<void> {
  return run('remove_attachments', inFolder(input))
}

/* ---------- Exports, backups and copies ---------- */

/** Save a file in Downloads; returns its path. */
export function saveExportFile(filename: string, content: string): Promise<string> {
  return run<string>('save_export_file', { filename, content })
}

export function saveExportBytes(filename: string, bytes: Uint8Array): Promise<string> {
  return run<string>('save_export_bytes', { filename, content: Array.from(bytes) })
}

/** Save a vault and its attachments as one file in Downloads; returns its path. */
export function saveVaultExport(input: {
  vaultId: string
  filename: string
  content: string
}): Promise<string> {
  return run<string>('save_vault_export', inFolder(input))
}

/**
 * Write a backup of a vault and delete the older ones, keeping the `keep` newest
 * whose name starts with `prefix`. No `folder` = the app's own. Returns the path.
 */
export function saveBackupFile(input: {
  vaultId: string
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
  vaultId: string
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

type LiveCopyTarget = {
  vaultId: string
  folder: string
  /** File name without extension. */
  stem: string
}

/** Copy the saved vault file to `folder`, replacing the previous live copy. Returns the path. */
export function saveLiveCopy(target: LiveCopyTarget): Promise<string> {
  return run('save_live_copy', inFolder(target))
}

/** Make sure the copy is written on quit if it has not been by then. */
export function queueLiveCopy(target: LiveCopyTarget): Promise<void> {
  return run('queue_live_copy', inFolder(target)).catch(() => {})
}

/** Forget a queued live copy. The file already written stays. */
export function cancelLiveCopy(vaultId: string): Promise<void> {
  return run('cancel_live_copy', inFolder({ vaultId })).catch(() => {})
}

/** Hand over this vault's data for the team; it is also written if the app quits. */
export function queueDashboard(data: {
  vaultId: string
  folder: string
  filename: string
  content: string
}): Promise<void> {
  return invokeDesktop('queue_dashboard', inFolder(data))
}

/** Write the queued data. Returns its path, or null when nothing is queued. */
export function writeDashboard(vaultId: string): Promise<string | null> {
  return run<string | null>('write_dashboard', inFolder({ vaultId }))
}

/** What is in the shared folder: the names of the data files, and the page if there is one. */
export function readDashboardFolder(folder: string): Promise<{ files: string[]; page: string }> {
  return run('read_dashboard_folder', { folder })
}

/** Write the page of the whole team. */
export function writeDashboardPage(folder: string, content: string): Promise<void> {
  return run('write_dashboard_page', { folder, content })
}

/** Delete a file written earlier and drop the queued one. */
export function removeDashboard(vaultId: string, path: string): Promise<void> {
  return invokeDesktop('remove_dashboard', inFolder({ vaultId, path }))
}

/* ---------- Folders, links and documents ---------- */

type FolderState = 'ok' | 'missing' | 'file' | 'relative'

export function getFolderState(path: string): Promise<FolderState> {
  return invokeDesktop<FolderState>('folder_state', { path })
}

export function createFolder(path: string): Promise<void> {
  return invokeDesktop('create_folder', { path })
}

/** Show a file or folder in Explorer. Nothing in a browser. */
export async function revealInFolder(path: string): Promise<void> {
  if (isDesktopApp() && path.trim()) await run('reveal_path', { path })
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
export function openVaultDocument(docId: string, filename: string, content: Bytes): Promise<boolean> {
  const values = { 'doc-id': docId, filename }
  return logged('open_vault_document', sendBytes<boolean>('open_vault_document', content, values))
}

/** Remove the temporary copies of the documents opened. */
export async function clearOpenedDocuments(): Promise<void> {
  if (isDesktopApp()) await invokeDesktop('clear_opened_documents')
}
