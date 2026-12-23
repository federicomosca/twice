import { useEffect, useRef, useState } from 'react'
import {
  deleteProjectDocument,
  importProjectDocument,
  listProjectDocuments,
  MAX_PROJECT_DOCUMENT_BYTES,
} from '../db/queries'
import type { ProjectDocument } from '../db/types'
import { isDesktopApp, openVaultDocument } from '../db/desktopStore'
import { IconPlus, IconTrash } from './KindIcons'
import { tr } from '../lib/i18n/tr'

type Props = {
  projectId: string
  tick?: number
  onChanged?: () => void
  onFlash?: (message: string) => void
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/** Browser fallback: download the vault blob (desktop uses shell open). */
function downloadDocument(doc: ProjectDocument): void {
  const bytes = base64ToBytes(doc.content_b64)
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const blob = new Blob([copy], {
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

async function openDocument(
  doc: ProjectDocument,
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
    await openVaultDocument({
      filename: doc.name,
      contentB64: doc.content_b64,
      docId: doc.id,
    })
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    onFlash?.(detail || tr('Could not open document'))
  }
}

/** Import local files into a project — content stays in the vault (no cloud). */
export function ProjectDocumentsSection({
  projectId,
  tick,
  onChanged,
  onFlash,
}: Props) {
  const [docs, setDocs] = useState<ProjectDocument[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  const reload = () => {
    setDocs(listProjectDocuments(projectId))
  }

  useEffect(() => {
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, tick])

  const bump = () => {
    reload()
    onChanged?.()
  }

  const onPickFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    let imported = 0
    for (const file of Array.from(files)) {
      if (file.size > MAX_PROJECT_DOCUMENT_BYTES) {
        onFlash?.(
          tr('“{0}” is too large (max {1} MB)', file.name, Math.round(MAX_PROJECT_DOCUMENT_BYTES / (1024 * 1024))),
        )
        continue
      }
      try {
        const buffer = await file.arrayBuffer()
        const content_b64 = bytesToBase64(new Uint8Array(buffer))
        importProjectDocument({
          project_id: projectId,
          name: file.name,
          mime: file.type || 'application/octet-stream',
          content_b64,
          size_bytes: file.size,
        })
        imported += 1
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err)
        onFlash?.(detail || tr('Could not import “{0}”', file.name))
      }
    }
    if (inputRef.current) inputRef.current.value = ''
    if (imported > 0) {
      bump()
      onFlash?.(
        imported === 1
          ? tr('Document imported (local)')
          : tr('{0} documents imported (local)', imported),
      )
    }
  }

  return (
    <section className="moc-section project-docs-section" aria-label={tr('Documents')}>
      <div className="section-head">
        <h2>{tr('Documents')}</h2>
        <button
          type="button"
          className="add-action"
          onClick={() => inputRef.current?.click()}
        >
          <IconPlus className="kind-icon" />{tr('Import')}</button>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          onChange={(e) => void onPickFiles(e.target.files)}
        />
      </div>
      <p className="empty-hint project-docs-hint">{tr('Stored inside the vault, never uploaded (max 5 MB each). Large files make saves and backups heavier: for big ones, keep them in a folder and note the path here.')}</p>
      {docs.length === 0 ? (
        <p className="empty-hint">{tr('No documents imported yet.')}</p>
      ) : (
        <ul className="project-docs-list">
          {docs.map((doc) => (
            <li key={doc.id} className="project-doc-row">
              <button
                type="button"
                className="project-doc-open"
                onClick={() => void openDocument(doc, onFlash)}
                title={tr('Open with default app')}
              >
                <strong>{doc.name}</strong>
                <span className="muted small">{formatSize(doc.size_bytes)}</span>
              </button>
              <button
                type="button"
                className="ghost danger icon-action"
                title={tr('Delete')}
                aria-label={tr('Delete {0}', doc.name)}
                onClick={() => {
                  deleteProjectDocument(doc.id)
                  bump()
                }}
              >
                <IconTrash className="kind-icon" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
