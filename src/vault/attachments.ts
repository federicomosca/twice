/**
 * What is inside the documents. On the desktop each one is in a file of its own
 * beside the vault, encrypted with a key that only the vault has. It is written
 * once and never changes: saving the vault does not touch it, nor does a new
 * password.
 *
 * `files.content` holds it only until then, as in a vault exported from a browser,
 * where it is always there.
 */
import type { Database } from 'sql.js'
import { DOCUMENT_TABLES } from '../db/documents'
import { allRows, countRows, insertRow, oneRow, write } from '../db/rows'
import { autoBackupPref } from '../lib/autoBackupPref'
import { isDesktopApp } from '../lib/desktop'
import { formatLocalDay } from '../lib/formatDate'
import { tr } from '../lib/i18n/tr'
import { oldestBackupDay } from './autoBackup'
import { type Bytes, decryptFile, encryptFile, newFileKey, sha256Of } from './crypto'
import { currentVaultId, getOpenVault } from './current'
import { loadAttachment, missingAttachments, removeAttachments, saveAttachment } from './desktopStore'
import { saveVault } from './saveVault'

const USED = DOCUMENT_TABLES.map((table) => `SELECT file_id FROM ${table}`).join(' UNION ')

/** Where the files are: beside the vault, or beside the backups in the chosen folder. */
const places = (vaultId: string) => ({ vaultId, chosen: autoBackupPref.load(vaultId).folder })

/** Keep what is inside a document, and return its id for the row of the document. */
export async function keepFile(content: Bytes, sha256: string): Promise<string> {
  const file = { id: crypto.randomUUID(), key: newFileKey(), sha256 }
  if (!isDesktopApp()) return insertRow('files', { ...file, content })
  await saveAttachment(currentVaultId(), file.id, await encryptFile(content, file.key))
  return insertRow('files', file)
}

/** What is inside a document. Throws when it is nowhere. */
export async function readFile(id: string): Promise<Bytes> {
  const file = oneRow<{ key: string; content: Bytes | null }>(
    'SELECT key, content FROM files WHERE id = :id',
    { id },
  )
  if (!file) throw new Error(tr('Document has no content'))
  if (file.content) return file.content
  const from = places(currentVaultId())
  const load = async (damaged: boolean) =>
    decryptFile(await loadAttachment({ ...from, fileId: id, damaged }), file.key)
  // A damaged file does not decrypt: the one of a backup takes its place.
  return load(false)
    .catch(() => load(true))
    .catch(() => {
      throw new Error(tr('This file is neither beside the vault nor in its backups'))
    })
}

/** Put the files in order: when a vault opens, and now and then. Returns how many left the vault. */
export async function tidyFiles(): Promise<number> {
  const vault = getOpenVault()
  const moved = await moveFilesOut()
  // Locked, or another one opened: the rest is for the next time.
  if (getOpenVault() === vault) await bringFilesBack()
  if (getOpenVault() === vault) await dropUnusedFiles()
  return moved
}

/**
 * Give a file of its own to what is still inside the vault. All or nothing:
 * after an error everything is still inside, and the next time starts again.
 */
async function moveFilesOut(): Promise<number> {
  const vault = getOpenVault()
  const inside = allRows<{ id: string }>('SELECT id FROM files WHERE content IS NOT NULL')
  if (!vault || !isDesktopApp() || inside.length === 0) return 0
  // Their keys go on disk first and, before them, the vault as it was.
  const failure = await saveVault()
  if (failure !== null) throw new Error(failure)

  const hashes = new Map<string, string>()
  for (const { id } of inside) {
    // Another vault was opened: this one goes on the next time.
    if (getOpenVault() !== vault) return 0
    const file = oneRow<{ key: string; content: Bytes | null }>(
      'SELECT key, content FROM files WHERE id = :id',
      { id },
    )
    if (!file?.content) continue
    const sha256 = await sha256Of(file.content)
    await saveAttachment(vault.id, id, await encryptFile(file.content, file.key))
    const saved = await loadAttachment({ vaultId: vault.id, chosen: '', fileId: id, damaged: false })
    if ((await sha256Of(await decryptFile(saved, file.key))) !== sha256) {
      throw new Error(tr('A file was not written correctly'))
    }
    hashes.set(id, sha256)
  }
  if (getOpenVault() !== vault) return 0
  for (const [id, sha256] of hashes) {
    write('UPDATE files SET content = NULL, sha256 = :sha256 WHERE id = :id', { id, sha256 })
  }
  // Without it the vault would keep its size.
  write('VACUUM')
  return hashes.size
}

/** Put back from the backups the files that are missing. Returns how many are nowhere. */
export async function bringFilesBack(): Promise<number> {
  const ids = allRows<{ id: string }>(`SELECT id FROM files WHERE content IS NULL AND id IN (${USED})`)
  if (!isDesktopApp() || ids.length === 0) return 0
  const missing = await missingAttachments({ ...places(currentVaultId()), ids: ids.map(({ id }) => id) })
  return missing.length
}

/**
 * Delete the files that no document has any more, but not while a backup from
 * before is there: going back to it must find them. Never before the day after.
 */
async function dropUnusedFiles(): Promise<void> {
  const vault = getOpenVault()
  const today = formatLocalDay()
  const newlyUnused = `deleted_on IS NULL AND id NOT IN (${USED})`
  if (countRows(`files WHERE ${newlyUnused}`) > 0) {
    write(`UPDATE files SET deleted_on = :today WHERE ${newlyUnused}`, { today })
  }
  // A folder that does not answer can have an older one: then nothing goes.
  const oldest = await oldestBackupDay().catch(() => '')
  if (getOpenVault() !== vault) return
  const ids = allRows<{ id: string }>(
    `SELECT id FROM files WHERE deleted_on < :day AND id NOT IN (${USED})`,
    { day: oldest ?? today },
  ).map(({ id }) => id)
  if (ids.length === 0) return
  // The saved vault must not have their documents either.
  if ((await saveVault()) !== null || getOpenVault() !== vault) return
  if (isDesktopApp()) await removeAttachments({ ...places(currentVaultId()), ids })
  if (getOpenVault() !== vault) return
  for (const id of ids) write('DELETE FROM files WHERE id = :id', { id })
}

/* ---------- Another vault takes the place of the open one ---------- */

/** The files that come with an imported vault, by id: put them where it looks for them. */
export async function receiveFiles(
  vaultId: string,
  imported: Database,
  files = new Map<string, Blob>(),
): Promise<void> {
  for (const [id, file] of files) {
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (isDesktopApp()) {
      await saveAttachment(vaultId, id, bytes)
      continue
    }
    const key = imported.exec('SELECT key FROM files WHERE id = ?', [id])[0]?.values[0][0]
    if (!key) continue
    imported.run('UPDATE files SET content = ? WHERE id = ?', [await decryptFile(bytes, String(key)), id])
  }
}

/** Those that are not beside the open vault, nor in its backups. */
export async function missingFiles(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set()
  if (!isDesktopApp()) {
    const here = new Set(allRows<{ id: string }>('SELECT id FROM files WHERE content IS NOT NULL').map(({ id }) => id))
    return new Set(ids.filter((id) => !here.has(id)))
  }
  return new Set(await missingAttachments({ ...places(currentVaultId()), ids }))
}

/** Take away files just received, when the import did not end well. */
export async function removeFiles(ids: string[]): Promise<void> {
  if (isDesktopApp() && ids.length > 0) await removeAttachments({ ...places(currentVaultId()), ids })
}

/** Give a new vault the files it names and did not `receive`, if the open one has them. */
export async function copyFilesTo(
  vaultId: string,
  imported: Database,
  received = new Map<string, Blob>(),
): Promise<void> {
  if (!isDesktopApp()) return
  const named = imported.exec(`SELECT id FROM files WHERE content IS NULL AND id IN (${USED})`)[0]?.values ?? []
  const ids = named.map(([id]) => String(id)).filter((id) => !received.has(id))
  const missing = await missingFiles(ids)
  const from = places(currentVaultId())
  for (const fileId of ids.filter((id) => !missing.has(id))) {
    await saveAttachment(vaultId, fileId, await loadAttachment({ ...from, fileId, damaged: false }))
  }
}

/** The files of the vault that goes: in the one that comes, `dropUnusedFiles` finds them. */
export const listFiles = () => allRows<{ id: string; key: string }>('SELECT id, key FROM files')

export function rememberFiles(files: ReturnType<typeof listFiles>): void {
  for (const file of files) write('INSERT OR IGNORE INTO files (id, key) VALUES (:id, :key)', file)
}
