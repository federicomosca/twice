/**
 * Files imported into the vault. They sit in five tables, by where they are: on
 * a project, on a Topic or an Item, on a note, on a page of Books, or loose
 * (imported from the Documents page and not linked yet).
 */
import type { SqlValue } from 'sql.js'
import { v4 as uuid } from 'uuid'
import { tr } from '../lib/i18n/tr'
import { getDatabase, persistDatabase } from './client'
import { allRows, nowIso, oneRow } from './rows'
import { getProject } from './projects'
import type {
  ArchivedDocument,
  DocumentOwnerKind,
  DocumentPlace,
  DocumentTarget,
  NewDocument,
  VaultDocument,
} from './types'
import { getProjectConfig, updateProjectSectionFlags } from './vaultConfig'

/** Files stay small so the vault stays quick to save. */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024

type Source = DocumentPlace['kind']

const TABLE: Record<Source, string> = {
  project: 'project_documents',
  topic: 'entity_documents',
  item: 'entity_documents',
  note: 'note_documents',
  'book-page': 'book_page_documents',
  loose: 'loose_documents',
}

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

const asParams = (values: Record<string, SqlValue>) =>
  Object.fromEntries(Object.entries(values).map(([key, value]) => [`:${key}`, value]))

const mapDocument = (r: Record<string, SqlValue>): VaultDocument => ({
  id: String(r.id),
  name: String(r.name),
  mime: String(r.mime),
  content_b64: String(r.content_b64),
  size_bytes: Number(r.size_bytes),
  created_at: String(r.created_at),
})

export function listDocuments(place: DocumentPlace): VaultDocument[] {
  const columns = placeColumns(place)
  const where = Object.keys(columns).map((c) => `${c} = :${c}`)
  return allRows(
    `SELECT * FROM ${TABLE[place.kind]} WHERE ${where.join(' AND ') || '1'}
     ORDER BY created_at DESC, name COLLATE NOCASE`,
    asParams(columns),
  ).map(mapDocument)
}

export function getDocument(source: Source, id: string): VaultDocument | null {
  const row = oneRow(`SELECT * FROM ${TABLE[source]} WHERE id = :id`, { ':id': id })
  return row ? mapDocument(row) : null
}

export function addDocument(place: DocumentPlace, file: NewDocument): VaultDocument {
  if (file.size_bytes > MAX_DOCUMENT_BYTES) {
    throw new Error(
      tr('File too large (max {0} MB)', Math.round(MAX_DOCUMENT_BYTES / (1024 * 1024))),
    )
  }
  const values = {
    id: uuid(),
    ...placeColumns(place),
    name: file.name.trim() || 'document',
    mime: file.mime?.trim() || 'application/octet-stream',
    content_b64: file.content_b64,
    size_bytes: file.size_bytes,
    created_at: nowIso(),
  }
  const columns = Object.keys(values)
  getDatabase().run(
    `INSERT INTO ${TABLE[place.kind]} (${columns.join(', ')})
     VALUES (${columns.map((c) => `:${c}`).join(', ')})`,
    asParams(values),
  )
  persistDatabase()
  return values
}

export function deleteDocument(source: Source, id: string): void {
  getDatabase().run(`DELETE FROM ${TABLE[source]} WHERE id = :id`, { ':id': id })
  persistDatabase()
}

/** Topics and Items are not a foreign key of their documents: delete them too. */
export function deleteEntityDocuments(kind: DocumentOwnerKind, ownerIds: string[]): void {
  for (const id of ownerIds) {
    getDatabase().run(
      `DELETE FROM entity_documents WHERE owner_kind = :kind AND owner_id = :id`,
      { ':kind': kind, ':id': id },
    )
  }
}

/**
 * Give the Topics and Items without a choice of their own what their Project
 * shows now, so a later change to the Project (or a move) leaves them alone.
 */
export function stampDocumentFlags(
  only: { projectId?: string; topicId?: string; itemId?: string } = {},
): void {
  const db = getDatabase()
  const stamp = (table: 'topics' | 'items', where: string, id: string) => {
    for (const row of allRows(
      `SELECT DISTINCT project_id FROM ${table} WHERE documents_on IS NULL AND ${where}`,
      { ':id': id },
    )) {
      const project = getProject(String(row.project_id))
      if (!project) continue
      const on = getProjectConfig(project).project_documents ? 1 : 0
      db.run(
        `UPDATE ${table} SET documents_on = :on
         WHERE documents_on IS NULL AND project_id = :project AND ${where}`,
        { ':on': on, ':project': project.id, ':id': id },
      )
    }
  }
  if (only.itemId) stamp('items', 'id = :id', only.itemId)
  else if (only.topicId) {
    stamp('topics', 'id = :id', only.topicId)
    stamp('items', 'topic_id = :id', only.topicId)
  } else if (only.projectId) {
    stamp('topics', 'project_id = :id', only.projectId)
    stamp('items', 'project_id = :id', only.projectId)
  } else {
    stamp('topics', ':id = :id', '')
    stamp('items', ':id = :id', '')
  }
}

export const ownerTable = (kind: DocumentOwnerKind) =>
  kind === 'topic' ? 'topics' : 'items'

/** Whether a Topic or an Item shows its Documents section. */
export function documentsOn(kind: DocumentOwnerKind, id: string): boolean {
  const row = oneRow(
    `SELECT project_id, documents_on FROM ${ownerTable(kind)} WHERE id = :id`,
    { ':id': id },
  )
  if (!row) return false
  if (row.documents_on != null) return Boolean(Number(row.documents_on))
  const project = getProject(String(row.project_id))
  return project ? Boolean(getProjectConfig(project).project_documents) : false
}

export function setDocumentsOn(
  kind: DocumentOwnerKind,
  id: string,
  on: boolean,
): void {
  getDatabase().run(
    `UPDATE ${ownerTable(kind)} SET documents_on = :on WHERE id = :id`,
    { ':on': on ? 1 : 0, ':id': id },
  )
  persistDatabase()
}

/** Every imported document of the vault, newest first. Contents are not loaded. */
export function listDocumentArchive(): ArchivedDocument[] {
  return allRows(
    `SELECT d.id, 'project' AS source, p.id AS owner_id, p.name AS owner_title,
            p.id AS project_id, p.name AS project_name, p.archived,
            d.name, d.size_bytes, d.created_at
       FROM project_documents d JOIN projects p ON p.id = d.project_id
     UNION ALL
     SELECT d.id, 'topic', t.id, t.title, p.id, p.name, p.archived,
            d.name, d.size_bytes, d.created_at
       FROM entity_documents d
       JOIN topics t ON d.owner_kind = 'topic' AND t.id = d.owner_id
       JOIN projects p ON p.id = t.project_id
     UNION ALL
     SELECT d.id, 'item', i.id, i.title, p.id, p.name, p.archived,
            d.name, d.size_bytes, d.created_at
       FROM entity_documents d
       JOIN items i ON d.owner_kind = 'item' AND i.id = d.owner_id
       JOIN projects p ON p.id = i.project_id
     UNION ALL
     SELECT d.id, 'note', n.id, n.title, NULL, NULL, 0,
            d.name, d.size_bytes, d.created_at
       FROM note_documents d JOIN notes n ON n.id = d.note_id
     UNION ALL
     SELECT d.id, 'book-page', b.id, b.title, NULL, NULL, 0,
            d.name, d.size_bytes, d.created_at
       FROM book_page_documents d JOIN book_pages b ON b.id = d.page_id
     UNION ALL
     SELECT d.id, 'loose', '', '', NULL, NULL, 0,
            d.name, d.size_bytes, d.created_at
       FROM loose_documents d
     ORDER BY 10 DESC, 8`,
  ).map((r) => ({
    id: String(r.id),
    source: String(r.source) as ArchivedDocument['source'],
    owner_id: String(r.owner_id),
    owner_title: String(r.owner_title ?? ''),
    project_id: r.project_id == null ? null : String(r.project_id),
    project_name: r.project_name == null ? null : String(r.project_name),
    archived: Boolean(Number(r.archived)),
    name: String(r.name),
    size_bytes: Number(r.size_bytes ?? 0),
    created_at: String(r.created_at),
  }))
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
  ).map((r) => ({
    kind: String(r.kind) as DocumentTarget['kind'],
    id: String(r.id),
    title: String(r.title ?? ''),
    context: String(r.context ?? ''),
  }))
}

/**
 * Move a loose document to a project, Topic, Item, note or page of Books. A
 * Documents section that is off there is turned on, so the file stays in sight.
 */
export function linkLooseDocument(
  id: string,
  target: Pick<DocumentTarget, 'kind' | 'id'>,
): void {
  const doc = getDocument('loose', id)
  if (!doc) throw new Error(tr('Document has no content'))
  addDocument(target, doc)
  if (target.kind === 'project') {
    const project = getProject(target.id)
    if (project && !getProjectConfig(project).project_documents) {
      updateProjectSectionFlags(target.id, { project_documents: true })
    }
  } else if (target.kind === 'topic' || target.kind === 'item') {
    if (!documentsOn(target.kind, target.id)) setDocumentsOn(target.kind, target.id, true)
  }
  deleteDocument('loose', id)
}
