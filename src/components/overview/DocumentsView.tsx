import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import {
  deleteDocument,
  getDocument,
  linkLooseDocument,
  listDocumentArchive,
} from '../../db/documents'
import type { ArchivedDocument } from '../../db/types'
import { formatSize, openDocument } from '../../lib/documents'
import { useImportFiles } from '../fields/useImportFiles'
import { formatDate } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { pickFiles } from '../../lib/pickFiles'
import { DeleteButton } from '../common/DeleteButton'
import { ConfirmDialog } from '../dialogs/ConfirmDialog'
import { RecordPickerDialog } from '../dialogs/RecordPickerDialog'
import {
  IconBook,
  IconDocument,
  IconItem,
  IconPenLine,
  IconPlus,
  IconProject,
  IconTopic,
} from '../common/KindIcons'
import { PageHelp } from '../common/PageHelp'
import { PaneBackNav } from '../common/PaneBackNav'

const ICONS = {
  loose: IconDocument,
  project: IconProject,
  topic: IconTopic,
  item: IconItem,
  note: IconPenLine,
  'book-page': IconBook,
}

/**
 * Every imported document of the vault in one place. Files can be deleted here;
 * loose ones are also imported and linked here.
 */
export function DocumentsView() {
  const { open, refresh, flash } = useApp()
  const [query, setQuery] = useState('')
  const [linking, setLinking] = useState<ArchivedDocument | null>(null)
  const [deleting, setDeleting] = useState<ArchivedDocument | null>(null)
  const [dragging, setDragging] = useState(false)

  const importing = useImportFiles()

  const importDocuments = async (files: File[]) => {
    const imported = await importing.run({ kind: 'loose' }, files)
    if (imported === 0) return
    // A search would hide what was just imported.
    setQuery('')
    refresh()
  }

  const openFile = (doc: ArchivedDocument) => {
    const full = getDocument(doc.source, doc.id)
    if (full) void openDocument(full, flash)
  }

  const all = listDocumentArchive()
  const needle = query.trim().toLocaleLowerCase()
  const shown = needle
    ? all.filter((d) =>
        [d.name, d.project_name].some((text) =>
          text?.toLocaleLowerCase().includes(needle),
        ),
      )
    : all

  const projects = new Map<string, ArchivedDocument[]>()
  for (const doc of shown) {
    if (!doc.project_id) continue
    const rows = projects.get(doc.project_id)
    if (rows) rows.push(doc)
    else projects.set(doc.project_id, [doc])
  }
  const groups = [...projects.values()].sort((a, b) =>
    (a[0].project_name ?? '').localeCompare(b[0].project_name ?? ''),
  )
  const notes = shown.filter((d) => d.source === 'note')
  const inBooks = shown.filter((d) => d.source === 'book-page')
  const loose = shown.filter((d) => d.source === 'loose')

  const rows = (docs: ArchivedDocument[]) => (
    <ul className="list-rows indented">
      {docs.map((doc) => {
        const Icon = ICONS[doc.source]
        return (
          <li key={doc.id} className="list-row">
            <button
              type="button"
              className="list-row-open"
              title={tr('Open with default app')}
              onClick={() => openFile(doc)}
            >
              <IconDocument className="kind-icon" />
              <span className="list-row-name">{doc.name}</span>
              <span className="muted small doc-meta">
                {formatSize(doc.size_bytes)} · {formatDate(doc.created_at)}
              </span>
            </button>
            {doc.source === 'loose' ? (
              <button
                type="button"
                className="ghost doc-origin"
                onClick={() => setLinking(doc)}
              >
                {tr('Link to…')}
              </button>
            ) : (
              <button
                type="button"
                className="ghost doc-origin"
                title={tr('Go to {0}', doc.owner_title)}
                onClick={() =>
                  open({ kind: doc.source as Exclude<typeof doc.source, 'loose'>, id: doc.owner_id })
                }
              >
                <Icon className="kind-icon" />
                <span>{doc.owner_title}</span>
              </button>
            )}
            <DeleteButton label={tr('Delete {0}', doc.name)} onClick={() => setDeleting(doc)} />
          </li>
        )
      })}
    </ul>
  )

  return (
    <div
      className={`pane documents-pane${dragging ? ' dropping' : ''}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
        setDragging(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setDragging(false)
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDragging(false)
        void importDocuments(Array.from(e.dataTransfer.files))
      }}
    >
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Documents')}
            kindIcon={<IconDocument className="kind-icon" />}
            fallback={{ kind: 'pickup' }}
          />
          <div className="page-title">
            <h1>{tr('Documents')}</h1>
            <PageHelp page="documents" />
          </div>
        </div>
        <div className="pane-actions">
          <button
            type="button"
            className="add-action"
            onClick={() =>
              pickFiles((files) => void importDocuments(files), { multiple: true })
            }
          >
            <IconPlus className="kind-icon" />{tr('Import')}</button>
        </div>
      </header>

      {all.length === 0 ? (
        <p className="empty-hint">{tr('No documents imported yet.')}</p>
      ) : (
        <>
          <div className="doc-toolbar">
            <input
              type="search"
              value={query}
              placeholder={tr('Search by file or project')}
              aria-label={tr('Search by file or project')}
              onChange={(e) => setQuery(e.target.value)}
            />
            <span className="muted small">
              {tr('Files: {0} · {1}', shown.length, formatSize(shown.reduce((n, d) => n + d.size_bytes, 0)))}
            </span>
          </div>
          {loose.length ? (
            <section className="moc-section doc-flat">
              <h2>{tr('Unlinked')}</h2>
              {rows(loose)}
            </section>
          ) : null}
          {groups.length ? (
            <section className="moc-section">
              <h2>{tr('Projects')}</h2>
              <div className="list-groups">
                {groups.map((docs) => (
                  <section key={docs[0].project_id}>
                    <h3 className="list-group-title">
                      {docs[0].project_name}
                      {docs[0].archived ? ` · ${tr('Archived')}` : ''}
                    </h3>
                    {rows(docs)}
                  </section>
                ))}
              </div>
            </section>
          ) : null}
          {notes.length ? (
            <section className="moc-section doc-flat">
              <h2>{tr('Notes')}</h2>
              {rows(notes)}
            </section>
          ) : null}
          {inBooks.length ? (
            <section className="moc-section doc-flat">
              <h2>{tr('Books')}</h2>
              {rows(inBooks)}
            </section>
          ) : null}
          {shown.length === 0 ? (
            <p className="empty-hint">{tr('No documents match.')}</p>
          ) : null}
        </>
      )}

      {linking ? (
        <RecordPickerDialog
          title={tr('Link “{0}” to…', linking.name)}
          onCancel={() => setLinking(null)}
          onPick={(target) => {
            linkLooseDocument(linking.id, target)
            setLinking(null)
            refresh()
            flash(tr('Linked to {0}', target.title))
          }}
        />
      ) : null}

      {deleting ? (
        <ConfirmDialog
          title={tr('Delete {0}', deleting.name)}
          message={
            deleting.source === 'loose'
              ? tr('This permanently removes the file from the vault.')
              : tr('This permanently removes the file from the vault and from “{0}”.', deleting.owner_title)
          }
          confirmLabel={tr('Delete')}
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            deleteDocument(deleting.source, deleting.id)
            setDeleting(null)
            refresh()
          }}
        />
      ) : null}
      {importing.dialog}
    </div>
  )
}
