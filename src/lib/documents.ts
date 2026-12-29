import { fromBase64, toBase64 } from './base64'
import { downloadFile } from './saveFile'
import { openVaultDocument } from '../db/desktopStore'
import { isDesktopApp } from './desktop'
import { MAX_DOCUMENT_BYTES, addDocument } from '../db/documents'
import { findSameDocument, resourceOwnerLabel } from '../db/resources'
import type { DocumentPlace } from '../db/types'
import { tr } from './i18n/tr'
import { errorDetail } from './errors'

type VaultFile = {
  id: string
  name: string
  mime: string
  content_b64: string
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** Import files from the computer; returns how many. The reasons of the others are shown. */
export async function importFiles(
  place: DocumentPlace,
  files: FileList | null,
  onFlash: (message: string) => void = () => {},
): Promise<number> {
  let imported = 0
  for (const file of Array.from(files ?? [])) {
    if (file.size > MAX_DOCUMENT_BYTES) {
      onFlash(
        tr('“{0}” is too large (max {1} MB)', file.name, Math.round(MAX_DOCUMENT_BYTES / (1024 * 1024))),
      )
      continue
    }
    try {
      const content_b64 = toBase64(new Uint8Array(await file.arrayBuffer()))
      const same =
        place.kind === 'loose' || place.kind === 'note'
          ? null
          : findSameDocument(place.kind, place.id, content_b64)
      if (same) {
        onFlash(tr('“{0}” is already in this project, on {1}', file.name, resourceOwnerLabel(same)))
        continue
      }
      addDocument(place, { name: file.name, mime: file.type, content_b64, size_bytes: file.size })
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
  doc: VaultFile,
  onFlash?: (message: string) => void,
): Promise<void> {
  if (!doc.content_b64.trim()) {
    onFlash?.(tr('Document has no content'))
    return
  }
  if (!isDesktopApp()) {
    downloadFile(doc.name || 'document', new Blob([fromBase64(doc.content_b64)]))
    return
  }
  try {
    const opened = await openVaultDocument({
      filename: doc.name,
      contentB64: doc.content_b64,
      docId: doc.id,
    })
    if (!opened) onFlash?.(tr('This file can run programs: open it from its folder if you trust it'))
  } catch (err) {
    const detail = errorDetail(err)
    onFlash?.(detail || tr('Could not open document'))
  }
}
