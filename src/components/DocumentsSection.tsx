import { useEffect, useRef, useState } from 'react'
import { MAX_PROJECT_DOCUMENT_BYTES } from '../db/queries'
import { bytesToBase64, formatSize, openDocument } from '../lib/documents'
import { IconPlus, IconTrash } from './KindIcons'
import { tr } from '../lib/i18n/tr'

type VaultDocument = {
  id: string
  name: string
  mime: string
  content_b64: string
  size_bytes: number
}

type Props = {
  /** Changes when the owner of the list does. */
  ownerKey: string
  list: () => VaultDocument[]
  add: (file: {
    name: string
    mime: string
    content_b64: string
    size_bytes: number
  }) => void
  remove: (id: string) => void
  /** Where these bytes already are in the project, if they are. */
  alreadyOn?: (contentB64: string) => string | null
  tick?: number
  onChanged?: () => void
  onFlash?: (message: string) => void
}

/** Import local files — content stays in the vault (no cloud). */
export function DocumentsSection({
  ownerKey,
  list,
  add,
  remove,
  alreadyOn,
  tick,
  onChanged,
  onFlash,
}: Props) {
  const [docs, setDocs] = useState<VaultDocument[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  const reload = () => {
    setDocs(list())
  }

  useEffect(() => {
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerKey, tick])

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
        const where = alreadyOn?.(content_b64)
        if (where) {
          onFlash?.(tr('“{0}” is already in this project, on {1}', file.name, where))
          continue
        }
        add({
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
      <p className="empty-hint project-docs-hint" style={{ whiteSpace: 'pre-line' }}>{tr('Stored inside the vault (max 5 MB each).\nLarge files make saves and backups heavier: for big ones, consider keeping them in a folder and noting the local path.')}</p>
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
                  remove(doc.id)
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
