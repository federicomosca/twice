/**
 * Documents imported into the vault. They sit in five tables, by where they are:
 * on a project, on a Topic or an Item, on a note, on a page of Books, or loose
 * (imported from the Documents page and not linked yet). What is inside them is
 * apart, in `files` (see `src/vault/attachments.ts`).
 */
import { isDesktopApp } from '../lib/desktop'
import { tr } from '../lib/i18n/tr'
import { allRows, deleteRow, insertRow, isOwner, nowIso, oneRow } from './rows'
import { sectionOn, showSection } from './sections'
import type {
  ArchivedDocument,
  DocumentPlace,
  DocumentTarget,
  NewDocument,
  VaultDocument,
} from './types'

/** In a browser they stay in the vault, which has little room. */
export const MAX_DOCUMENT_MB = isDesktopApp() ? 50 : 5

type Source = DocumentPlace['kind']

const TABLE: Record<Source, string> = {
  project: 'project_documents',
  topic: 'entity_documents',
  item: 'entity_documents',
  note: 'note_documents',
  'book-page': 'book_page_documents',
  loose: 'loose_documents',
}

export const DOCUMENT_TABLES = [...new Set(Object.values(TABLE))]

/** The columns that say where a document is, and their values. */
function placeColumns(place: DocumentPlace): Record<string, string> {
  switch (place.kind) {
    case 'project':
      return { project_id: place.id }
    case 'note':
      return { note_id: place.id }
    case 'book-page':
      return { page_id: place.id }
    case 'topic':
    case 'item':
      return { owner_kind: place.kind, owner_id: place.id }
    case 'loose':
      return {}
  }
}

export function listDocuments(place: DocumentPlace): VaultDocument[] {
  const columns = placeColumns(place)
  const where = Object.keys(columns).map((name) => `${name} = :${name}`)
  return allRows(
    `SELECT * FROM ${TABLE[place.kind]} WHERE ${where.join(' AND ') || '1'}
     ORDER BY created_at DESC, name COLLATE NOCASE`,
    columns,
  )
}

export function getDocument(source: Source, id: string): VaultDocument | null {
  return oneRow(`SELECT * FROM ${TABLE[source]} WHERE id = :id`, { id })
}

export function addDocument(place: DocumentPlace, file: NewDocument): VaultDocument {
  const document = {
    name: file.name.trim() || 'document',
    mime: file.mime?.trim() || 'application/octet-stream',
    file_id: file.file_id,
    size_bytes: file.size_bytes,
    created_at: nowIso(),
  }
  const id = insertRow(TABLE[place.kind], { ...placeColumns(place), ...document })
  return { id, ...document }
}

export function deleteDocument(source: Source, id: string): void {
  deleteRow(TABLE[source], id)
}

/** Every imported document of the vault, newest first. */
export function listDocumentArchive(): ArchivedDocument[] {
  const file = 'd.name, d.file_id, d.size_bytes, d.created_at'
  const ofProject = 'p.id AS project_id, p.name AS project_name, p.archived'
  const ofNone = 'NULL, NULL, 0'
  return allRows<ArchivedDocument>(
    `SELECT d.id, 'project' AS source, p.id AS owner_id, p.name AS owner_title, ${ofProject}, ${file}
       FROM project_documents d JOIN projects p ON p.id = d.project_id
     UNION ALL
     SELECT d.id, 'topic', t.id, t.title, ${ofProject}, ${file}
       FROM entity_documents d
       JOIN topics t ON d.owner_kind = 'topic' AND t.id = d.owner_id
       JOIN projects p ON p.id = t.project_id
     UNION ALL
     SELECT d.id, 'item', i.id, i.title, ${ofProject}, ${file}
       FROM entity_documents d
       JOIN items i ON d.owner_kind = 'item' AND i.id = d.owner_id
       JOIN projects p ON p.id = i.project_id
     UNION ALL
     SELECT d.id, 'note', n.id, n.title, ${ofNone}, ${file}
       FROM note_documents d JOIN notes n ON n.id = d.note_id
     UNION ALL
     SELECT d.id, 'book-page', b.id, b.title, ${ofNone}, ${file}
       FROM book_page_documents d JOIN book_pages b ON b.id = d.page_id
     UNION ALL
     SELECT d.id, 'loose', '', '', ${ofNone}, ${file}
       FROM loose_documents d
     ORDER BY created_at DESC, name`,
  ).map((row) => ({ ...row, archived: Boolean(row.archived) }))
}

/** Everything a loose document can be linked to (archived projects excluded). */
export function listDocumentTargets(): DocumentTarget[] {
  return allRows(
    `SELECT 'project' AS kind, id, name AS title, '' AS context
       FROM projects WHERE archived = 0
     UNION ALL
     SELECT 'topic', t.id, t.title, p.name
       FROM topics t JOIN projects p ON p.id = t.project_id AND p.archived = 0
     UNION ALL
     SELECT 'item', i.id, i.title,
            p.name || COALESCE(' › ' || t.title, '')
       FROM items i JOIN projects p ON p.id = i.project_id AND p.archived = 0
       LEFT JOIN topics t ON t.id = i.topic_id
     UNION ALL
     SELECT 'note', id, title, '' FROM notes
     UNION ALL
     SELECT 'book-page', b.id, b.title, COALESCE(k.title, '')
       FROM book_pages b LEFT JOIN books k ON k.id = b.book_id`,
  )
}

/**
 * Move a document to a project, Topic, Item, note or page of Books. A Documents
 * section that is off there is turned on, so the file stays in sight.
 */
export function moveDocument(source: Source, id: string, target: Pick<DocumentTarget, 'kind' | 'id'>): void {
  const document = getDocument(source, id)
  if (!document) throw new Error(tr('That document is not there any more'))
  addDocument(target, document)
  if (isOwner(target) && !sectionOn(target, 'documents')) showSection(target, 'documents', true)
  deleteDocument(source, id)
}
