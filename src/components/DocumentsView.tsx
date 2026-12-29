import { useRef, useState } from 'react'
import {
  deleteDocument,
  getDocument,
  linkLooseDocument,
  listDocumentArchive,
} from '../db/documents'
import type { ArchivedDocument, NavSelection } from '../db/types'
import { formatSize, importFiles, openDocument } from '../lib/documents'
import { formatDate } from '../lib/formatDate'
import { tr } from '../lib/i18n/tr'
import { useI18n } from '../hooks/useI18n'
import { ConfirmDialog } from './ConfirmDialog'
import { DocumentTargetDialog } from './DocumentTargetDialog'
import {
  IconDocument,
  IconItem,
  IconPenLine,
  IconPlus,
  IconProject,
  IconTema,
  IconTrash,
} from './KindIcons'
import { PageHelp } from './PageHelp'
import { PaneBackNav } from './PaneBackNav'

type Props = {
  onBack: () => void
  backLabel?: string
  onOpen: (sel: NavSelection) => void
  onFlash?: (message: string) => void
}

const ICONS = {
  loose: IconDocument,
  project: IconProject,
  tema: IconTema,
  item: IconItem,
  note: IconPenLine,
}

/**
 * Every imported document of the vault in one place. Files can be deleted here;
 * loose ones are also imported and linked here.
 */
export function DocumentsView({ onBack, backLabel, onOpen, onFlash }: Props) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const [linking, setLinking] = useState<ArchivedDocument | null>(null)
  const [deleting, setDeleting] = useState<ArchivedDocument | null>(null)
  const [dragging, setDragging] = useState(false)
  /** The list is read from the vault on each render: this asks for one. */
  const [, setRevision] = useState(0)
  const reload = () => setRevision((n) => n + 1)
  const inputRef = useRef<HTMLInputElement>(null)

  const pickFiles = async (files: FileList | null) => {
    const imported = await importFiles({ kind: 'loose' }, files, onFlash)
    if (inputRef.current) inputRef.current.value = ''
    if (imported === 0) return
    // A search would hide what was just imported.
    setQuery('')
    reload()
  }

  const open = (doc: ArchivedDocument) => {
    const full = getDocument(doc.source, doc.id)
    if (full) void openDocument(full, onFlash)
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
              onClick={() => open(doc)}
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
                  onOpen({ kind: doc.source as 'project' | 'tema' | 'item' | 'note', id: doc.owner_id })
                }
              >
                <Icon className="kind-icon" />
                <span>{doc.owner_title}</span>
              </button>
            )}
            <button
              type="button"
              className="ghost danger icon-action"
              title={tr('Delete')}
              aria-label={tr('Delete {0}', doc.name)}
              onClick={() => setDeleting(doc)}
            >
              <IconTrash className="kind-icon" />
            </button>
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
        void pickFiles(e.dataTransfer.files)
      }}
    >
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={t('nav.documents')}
            kindIcon={<IconDocument className="kind-icon" />}
            backLabel={backLabel}
            onBack={onBack}
          />
          <div className="page-title">
            <h1>{t('nav.documents')}</h1>
            <PageHelp page="documents" />
          </div>
        </div>
        <div className="pane-actions">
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
            onChange={(e) => void pickFiles(e.target.files)}
          />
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
              <h2>{t('nav.projects')}</h2>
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
              <h2>{t('nav.notes')}</h2>
              {rows(notes)}
            </section>
          ) : null}
          {shown.length === 0 ? (
            <p className="empty-hint">{tr('No documents match.')}</p>
          ) : null}
        </>
      )}

      {linking ? (
        <DocumentTargetDialog
          title={tr('Link “{0}” to…', linking.name)}
          onCancel={() => setLinking(null)}
          onPick={(target) => {
            linkLooseDocument(linking.id, target)
            setLinking(null)
            reload()
            onFlash?.(tr('Linked to {0}', target.title))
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
            reload()
          }}
        />
      ) : null}
    </div>
  )
}
