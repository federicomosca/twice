import { useApp } from '../../app/AppContext'
import { deleteDocument, listDocuments } from '../../db/documents'
import type { DocumentPlace } from '../../db/types'
import { formatSize, importFiles, openDocument } from '../../lib/documents'
import { pickFiles } from '../../lib/pickFiles'
import { DeleteButton } from '../common/DeleteButton'
import { IconPlus } from '../common/KindIcons'
import { tr } from '../../lib/i18n/tr'

/** The documents of a project, a Topic, an Item, a note or a page of Books. */
export function DocumentsSection({ place }: { place: DocumentPlace & { id: string } }) {
  const { refresh, flash } = useApp()
  const docs = listDocuments(place)

  const importInto = () =>
    pickFiles(
      (files) =>
        void importFiles(place, files, flash).then((imported) => {
          if (imported > 0) refresh()
        }),
      { multiple: true },
    )

  return (
    <section className="moc-section project-docs-section" aria-label={tr('Documents')}>
      <div className="section-head">
        <h2>{tr('Documents')}</h2>
        <button
          type="button"
          className="add-action"
          onClick={importInto}
        >
          <IconPlus className="kind-icon" />{tr('Import')}</button>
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
                onClick={() => void openDocument(doc, flash)}
                title={tr('Open with default app')}
              >
                <strong>{doc.name}</strong>
                <span className="muted small">{formatSize(doc.size_bytes)}</span>
              </button>
              <DeleteButton
                label={tr('Delete {0}', doc.name)}
                onClick={() => {
                  deleteDocument(place.kind, doc.id)
                  refresh()
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
