import { appendCrashLog } from '../lib/crashLog'
import { VaultUnreadableError, errorDetail } from '../lib/vaultErrors'
import { workspaceFolderName } from '../lib/workspaces'
import { tr } from '../lib/i18n/tr'

/** Tauri IPC without importing `@tauri-apps/api` (keeps Vite/browser recoverable). */
type TauriInternals = {
  invoke: <T>(
    cmd: string,
    args?: Record<string, unknown>,
    options?: unknown,
  ) => Promise<T>
}

function getTauriInternals(): TauriInternals | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { __TAURI_INTERNALS__?: TauriInternals }
  return w.__TAURI_INTERNALS__ ?? null
}

/** True when running inside the Tauri desktop shell. */
export function isDesktopApp(): boolean {
  return getTauriInternals() != null ||
    (typeof window !== 'undefined' && '__TAURI__' in window)
}

async function invokeDesktop<T>(
  cmd: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const internals = getTauriInternals()
  if (!internals) {
    throw new Error(tr('Tauri IPC unavailable for command: {0}', cmd))
  }
  return internals.invoke<T>(cmd, args)
}

/**
 * Read a vault file. `null` only when there is no file; a file that exists but
 * cannot be read throws, so callers never mistake it for a missing vault.
 */
export async function loadDesktopDbDump(
  workspaceId: string,
): Promise<string | null> {
  if (!isDesktopApp()) return null
  try {
    return await invokeDesktop<string | null>('load_db_dump', {
      workspaceId: workspaceFolderName(workspaceId),
    })
  } catch (err) {
    console.error('TWICE: failed to load desktop DB dump', err)
    void logDesktopError('load_db_dump', err)
    throw new VaultUnreadableError(errorDetail(err))
  }
}

/** Write a vault file. Throws when it was not saved (the old file stays). */
export async function saveDesktopDbDump(
  data: string,
  workspaceId: string,
): Promise<void> {
  if (!isDesktopApp()) return
  try {
    await invokeDesktop('save_db_dump', {
      data,
      workspaceId: workspaceFolderName(workspaceId),
    })
  } catch (err) {
    console.error('TWICE: failed to save desktop DB dump', err)
    void logDesktopError('save_db_dump', err)
    throw new Error(errorDetail(err))
  }
}

/** Remove the AppData folder for a workspace vault (no-op in browser). */
export async function deleteDesktopVault(workspaceId: string): Promise<void> {
  if (!isDesktopApp()) return
  try {
    await invokeDesktop('delete_db_dump', {
      workspaceId: workspaceFolderName(workspaceId),
    })
  } catch (err) {
    console.error('TWICE: failed to delete desktop vault', err)
    void logDesktopError('delete_db_dump', err)
    throw err instanceof Error
      ? err
      : new Error(tr('Failed to delete desktop vault'))
  }
}

export async function getDesktopDataDir(): Promise<string | null> {
  if (!isDesktopApp()) return null
  try {
    return await invokeDesktop<string>('get_data_dir')
  } catch (err) {
    void logDesktopError('get_data_dir', err)
    return null
  }
}

/** Folder holding the file of one vault (see `workspace_dump_path` in Rust). */
export async function getDesktopVaultDir(
  workspaceId: string,
): Promise<string | null> {
  const dir = await getDesktopDataDir()
  if (!dir) return null
  const sep = dir.includes('\\') ? '\\' : '/'
  return [dir, 'workspaces', workspaceFolderName(workspaceId)].join(sep)
}

/**
 * Save an export dump under Downloads (AppData/exports fallback).
 * Returns the absolute path written. Browser: throws.
 */
export async function saveExportFile(
  filename: string,
  content: string,
): Promise<string> {
  if (!isDesktopApp()) {
    throw new Error(tr('Desktop export path unavailable in browser'))
  }
  try {
    return await invokeDesktop<string>('save_export_file', {
      filename,
      content,
    })
  } catch (err) {
    void logDesktopError('save_export_file', err)
    throw err instanceof Error ? err : new Error(tr('Failed to save export file'))
  }
}

/**
 * Write a vault backup copy and prune older ones (`keep` newest, matched by
 * `prefix`). Empty `folder` = AppData backups. Returns the absolute path.
 */
export async function saveBackupFile(input: {
  workspaceId: string
  filename: string
  content: string
  folder: string
  prefix: string
  keep: number
}): Promise<string> {
  if (!isDesktopApp()) {
    throw new Error(tr('Automatic backup needs the desktop app'))
  }
  try {
    return await invokeDesktop<string>('save_backup_file', {
      workspaceId: workspaceFolderName(input.workspaceId),
      filename: input.filename,
      content: input.content,
      folder: input.folder,
      prefix: input.prefix,
      keep: input.keep,
    })
  } catch (err) {
    void logDesktopError('save_backup_file', err)
    throw err instanceof Error
      ? err
      : new Error(typeof err === 'string' ? err : tr('Backup failed'))
  }
}

export type LiveCopyTarget = {
  workspaceId: string
  folder: string
  /** File name without extension. */
  stem: string
}

/** Copy the saved vault file to `folder`, replacing the previous live copy. */
export async function saveLiveCopy(
  target: LiveCopyTarget,
): Promise<{ path: string; bytes: number }> {
  try {
    return await invokeDesktop('save_live_copy', {
      ...target,
      workspaceId: workspaceFolderName(target.workspaceId),
    })
  } catch (err) {
    void logDesktopError('save_live_copy', err)
    throw new Error(errorDetail(err))
  }
}

/** Make sure the copy is written on quit if it has not been by then. */
export async function queueLiveCopy(target: LiveCopyTarget): Promise<void> {
  try {
    await invokeDesktop('queue_live_copy', {
      ...target,
      workspaceId: workspaceFolderName(target.workspaceId),
    })
  } catch (err) {
    void logDesktopError('queue_live_copy', err)
  }
}

/** Remove the clear copies of documents opened from a vault. */
export async function clearOpenedDocuments(): Promise<void> {
  if (!isDesktopApp()) return
  await invokeDesktop('clear_opened_documents')
}

/** Tell the desktop side when to ask for a lock; 0 minutes = never. */
export async function setAutoLock(
  onWindowsLock: boolean,
  idleMinutes: number,
): Promise<void> {
  await invokeDesktop('set_auto_lock', { onWindowsLock, idleMinutes })
}

export type FolderState = 'ok' | 'missing' | 'file' | 'relative'

export function getFolderState(path: string): Promise<FolderState> {
  return invokeDesktop<FolderState>('folder_state', { path })
}

export async function createFolder(path: string): Promise<void> {
  await invokeDesktop('create_folder', { path })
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
    ...input,
    workspaceId: workspaceFolderName(input.workspaceId),
    keepPath: input.keepPath ?? '',
    remove: input.remove ?? false,
  })
}

/** Forget a queued live copy. The file already written stays. */
export async function cancelLiveCopy(workspaceId: string): Promise<void> {
  try {
    await invokeDesktop('cancel_live_copy', {
      workspaceId: workspaceFolderName(workspaceId),
    })
  } catch (err) {
    void logDesktopError('cancel_live_copy', err)
  }
}

/** Normalize a pasted local path before shell/Explorer open. */
export function normalizeLocalPath(raw: string): string {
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

/** Reveal a file or folder in Explorer / Finder. No-op in browser. Throws on failure. */
export async function revealInFolder(path: string): Promise<void> {
  const normalized = normalizeLocalPath(path)
  if (!isDesktopApp() || !normalized) return
  try {
    await invokeDesktop('reveal_path', { path: normalized })
  } catch (err) {
    console.error('TWICE: failed to reveal path', err)
    void logDesktopError('reveal_path', err)
    throw err instanceof Error ? err : new Error(tr('Failed to open path'))
  }
}

/** Open an http(s) URL in the system browser (desktop). Browser: window.open. */
export async function openExternalUrl(url: string): Promise<void> {
  const href = url.trim()
  if (!href) return
  if (!isDesktopApp()) {
    window.open(href, '_blank', 'noopener,noreferrer')
    return
  }
  try {
    await invokeDesktop('open_url', { url: href })
  } catch (err) {
    console.error('TWICE: failed to open url', err)
    void logDesktopError('open_url', err)
    throw err instanceof Error ? err : new Error(tr('Failed to open URL'))
  }
}

/**
 * Write a vault-stored document to AppData cache and open it with the OS
 * default app. A file that would run is shown in its folder instead: returns
 * whether it was opened. Browser: throws.
 */
export async function openVaultDocument(input: {
  filename: string
  contentB64: string
  docId?: string
}): Promise<boolean> {
  if (!isDesktopApp()) {
    throw new Error(tr('Desktop document open unavailable in browser'))
  }
  const filename = input.filename.trim() || 'document'
  const contentB64 = input.contentB64.trim()
  if (!contentB64) {
    throw new Error(tr('Empty document content'))
  }
  try {
    return await invokeDesktop<boolean>('open_vault_document', {
      filename,
      contentB64,
      docId: input.docId?.trim() || null,
    })
  } catch (err) {
    console.error('TWICE: failed to open vault document', err)
    void logDesktopError('open_vault_document', err)
    throw err instanceof Error ? err : new Error(tr('Failed to open document'))
  }
}

/** Hand over the team dashboard page; it is also written if the app quits. */
export async function queueDashboard(page: {
  workspaceId: string
  folder: string
  filename: string
  content: string
}): Promise<void> {
  await invokeDesktop('queue_dashboard', {
    ...page,
    workspaceId: workspaceFolderName(page.workspaceId),
  })
}

/** Write the queued page. Returns its path, or null when nothing is queued. */
export async function writeDashboard(
  workspaceId: string,
): Promise<string | null> {
  try {
    return await invokeDesktop<string | null>('write_dashboard', {
      workspaceId: workspaceFolderName(workspaceId),
    })
  } catch (err) {
    void logDesktopError('write_dashboard', err)
    throw err
  }
}

/** Delete a page written earlier and drop the queued one. */
export async function removeDashboard(
  workspaceId: string,
  path: string,
): Promise<void> {
  await invokeDesktop('remove_dashboard', {
    workspaceId: workspaceFolderName(workspaceId),
    path,
  })
}

async function logDesktopError(cmd: string, err: unknown): Promise<void> {
  await appendCrashLog('ERROR', `Tauri ${cmd}: ${errorDetail(err)}`)
}

/** Write a binary export file under Downloads; returns its path. */
export async function saveExportBytes(filename: string, bytes: Uint8Array): Promise<string> {
  return invokeDesktop<string>('save_export_bytes', { filename, content: Array.from(bytes) })
}
