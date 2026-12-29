import { isDesktopApp, openVaultDocument } from '../db/desktopStore'
import { tr } from './i18n/tr'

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

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/** Browser fallback: download the vault blob (desktop uses shell open). */
function downloadDocument(doc: VaultFile): void {
  const blob = new Blob([base64ToBytes(doc.content_b64)], {
    type: doc.mime || 'application/octet-stream',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = doc.name || 'document'
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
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
    downloadDocument(doc)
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
    const detail = err instanceof Error ? err.message : String(err)
    onFlash?.(detail || tr('Could not open document'))
  }
}
