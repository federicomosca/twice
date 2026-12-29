import { useEffect, useRef, useState } from 'react'
import { deleteDocument, listDocuments } from '../db/documents'
import type { DocumentPlace, VaultDocument } from '../db/types'
import { formatSize, importFiles, openDocument } from '../lib/documents'
import { IconPlus, IconTrash } from './KindIcons'
import { tr } from '../lib/i18n/tr'

type Props = {
  place: DocumentPlace & { id: string }
  tick?: number
  onChanged?: () => void
  onFlash?: (message: string) => void
}

/** The documents of a project, a Topic, an Item or a note. */
export function DocumentsSection({ place, tick, onChanged, onFlash }: Props) {
  const { kind, id } = place
  const [docs, setDocs] = useState<VaultDocument[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => setDocs(listDocuments({ kind, id })), [kind, id, tick])

  const changed = () => {
    setDocs(listDocuments(place))
    onChanged?.()
  }

  const onPickFiles = async (files: FileList | null) => {
    const imported = await importFiles(place, files, onFlash)
    if (inputRef.current) inputRef.current.value = ''
    if (imported > 0) changed()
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
                  deleteDocument(kind, doc.id)
                  changed()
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
