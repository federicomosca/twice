import { downloadFile } from './saveFile'
import { keepFile, readFile } from '../vault/attachments'
import { sha256Of } from '../vault/crypto'
import { openVaultDocument } from '../vault/desktopStore'
import { isDesktopApp } from './desktop'
import { addDocument } from '../db/documents'
import { findSameDocument, resourceOwnerLabel } from '../db/resources'
import { isOwner } from '../db/rows'
import type { DocumentPlace, VaultDocument } from '../db/types'
import { tr } from './i18n/tr'
import { errorDetail } from './errors'

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** Import files from the computer; returns how many. The reasons of the others are shown. */
export async function importFiles(
  place: DocumentPlace,
  files: File[],
  onFlash: (message: string) => void,
): Promise<number> {
  let imported = 0
  for (const file of files) {
    try {
      const content = new Uint8Array(await file.arrayBuffer())
      const sha256 = await sha256Of(content)
      const same = isOwner(place) ? findSameDocument(place, sha256) : null
      if (same) {
        onFlash(tr('“{0}” is already in this project, on {1}', file.name, resourceOwnerLabel(same)))
        continue
      }
      const file_id = await keepFile(content, sha256)
      addDocument(place, { name: file.name, mime: file.type, file_id, size_bytes: file.size })
      imported += 1
    } catch (err) {
      onFlash(errorDetail(err))
    }
  }
  if (imported === 1) onFlash(tr('Document imported (local)'))
  else if (imported > 1) onFlash(tr('{0} documents imported (local)', imported))
  return imported
}

export async function openDocument(
  doc: Pick<VaultDocument, 'id' | 'name' | 'file_id'>,
  onFlash: (message: string) => void,
): Promise<void> {
  try {
    const content = await readFile(doc.file_id)
    if (!isDesktopApp()) return downloadFile(doc.name, new Blob([content]))
    const opened = await openVaultDocument(doc.id, doc.name, content)
    if (!opened) onFlash(tr('This file can run programs or scripts: open it from its folder if you trust it'))
  } catch (err) {
    onFlash(errorDetail(err))
  }
}
