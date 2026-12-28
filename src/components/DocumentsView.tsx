import { useState } from 'react'
import {
  getEntityDocument,
  getNoteDocument,
  getProjectDocument,
  listDocumentArchive,
} from '../db/queries'
import type { ArchivedDocument, NavSelection } from '../db/types'
import { formatSize, openDocument } from '../lib/documents'
import { formatDate } from '../lib/formatDate'
import { tr } from '../lib/i18n/tr'
import { useI18n } from '../hooks/useI18n'
import { IconDocument, IconItem, IconPenLine, IconProject, IconTema } from './KindIcons'
import { PageHelp } from './PageHelp'
import { PaneBackNav } from './PaneBackNav'

type Props = {
  onBack: () => void
  backLabel?: string
  onOpen: (sel: NavSelection) => void
  onFlash?: (message: string) => void
}

const ICONS = {
  project: IconProject,
  tema: IconTema,
  item: IconItem,
  note: IconPenLine,
}

function open(doc: ArchivedDocument, onFlash?: (message: string) => void) {
  const full =
    doc.source === 'project'
      ? getProjectDocument(doc.id)
      : doc.source === 'note'
        ? getNoteDocument(doc.id)
        : getEntityDocument(doc.id)
  if (full) void openDocument(full, onFlash)
}

/** Every imported document of the vault in one place. Read and open only. */
export function DocumentsView({ onBack, backLabel, onOpen, onFlash }: Props) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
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
              onClick={() => open(doc, onFlash)}
            >
              <IconDocument className="kind-icon" />
              <span className="list-row-name">{doc.name}</span>
              <span className="muted small doc-meta">
                {formatSize(doc.size_bytes)} · {formatDate(doc.created_at)}
              </span>
            </button>
            <button
              type="button"
              className="ghost doc-origin"
              title={tr('Go to {0}', doc.owner_title)}
              onClick={() => onOpen({ kind: doc.source, id: doc.owner_id })}
            >
              <Icon className="kind-icon" />
              <span>{doc.owner_title}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )

  return (
    <div className="pane">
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
            <section className="moc-section doc-notes">
              <h2>{t('nav.notes')}</h2>
              {rows(notes)}
            </section>
          ) : null}
          {shown.length === 0 ? (
            <p className="empty-hint">{tr('No documents match.')}</p>
          ) : null}
        </>
      )}
    </div>
  )
}
