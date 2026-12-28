/**
 * Knowledge of a project (“Manuale” in Italian): one page per area of the
 * software, saying how it works today and linking the Topics that made it so.
 */
import type { BindParams } from 'sql.js'
import { v4 as uuid } from 'uuid'
import { getDatabase, persistDatabase } from './client'
import type { ManualField, ManualPage } from './types'

function rows(sql: string, params: BindParams = {}): Record<string, unknown>[] {
  const stmt = getDatabase().prepare(sql)
  try {
    stmt.bind(params)
    const out: Record<string, unknown>[] = []
    while (stmt.step()) out.push(stmt.getAsObject())
    return out
  } finally {
    stmt.free()
  }
}

const now = () => new Date().toISOString().slice(0, 19)

const mapPage = (r: Record<string, unknown>): ManualPage => ({
  id: String(r.id),
  project_id: String(r.project_id),
  title: String(r.title),
  body: String(r.body),
  updated_at: String(r.updated_at),
})

export function listManualPages(projectId: string): ManualPage[] {
  return rows(
    `SELECT * FROM manual_pages WHERE project_id = :pid ORDER BY sort_order, created_at`,
    { ':pid': projectId },
  ).map(mapPage)
}

export function listAllManualPages(): (ManualPage & { project_name: string })[] {
  return rows(
    `SELECT m.*, p.name AS project_name FROM manual_pages m
     JOIN projects p ON p.id = m.project_id ORDER BY p.name, m.sort_order`,
  ).map((r) => ({ ...mapPage(r), project_name: String(r.project_name) }))
}

export function getManualPage(id: string): ManualPage | null {
  const found = rows(`SELECT * FROM manual_pages WHERE id = :id`, { ':id': id })[0]
  return found ? mapPage(found) : null
}

export function createManualPage(projectId: string, title: string, body = ''): ManualPage {
  const id = uuid()
  const at = now()
  getDatabase().run(
    `INSERT INTO manual_pages (id, project_id, title, body, sort_order, created_at, updated_at)
     VALUES (:id, :pid, :title, :body,
       (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM manual_pages WHERE project_id = :pid), :at, :at)`,
    { ':id': id, ':pid': projectId, ':title': title.trim(), ':body': body, ':at': at },
  )
  persistDatabase()
  return getManualPage(id)!
}

export function updateManualPage(id: string, patch: { title?: string; body?: string }): void {
  const page = getManualPage(id)
  if (!page) return
  getDatabase().run(
    `UPDATE manual_pages SET title = :title, body = :body, updated_at = :at WHERE id = :id`,
    { ':title': patch.title ?? page.title, ':body': patch.body ?? page.body, ':at': now(), ':id': id },
  )
  persistDatabase()
}

export function deleteManualPage(id: string): void {
  getDatabase().run(`DELETE FROM manual_page_topics WHERE page_id = :id`, { ':id': id })
  getDatabase().run(`DELETE FROM manual_pages WHERE id = :id`, { ':id': id })
  persistDatabase()
}

export function listManualFields(projectId: string): ManualField[] {
  return rows(
    `SELECT id, name, value FROM manual_fields WHERE project_id = :pid ORDER BY sort_order, rowid`,
    { ':pid': projectId },
  ).map((r) => ({ id: String(r.id), name: String(r.name), value: String(r.value) }))
}

export function createManualField(projectId: string, name = '', value = ''): string {
  const id = uuid()
  getDatabase().run(
    `INSERT INTO manual_fields (id, project_id, name, value, sort_order)
     VALUES (:id, :pid, :name, :value,
       (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM manual_fields WHERE project_id = :pid))`,
    { ':id': id, ':pid': projectId, ':name': name, ':value': value },
  )
  persistDatabase()
  return id
}

export function updateManualField(id: string, patch: { name?: string; value?: string }): void {
  getDatabase().run(
    `UPDATE manual_fields SET name = COALESCE(:name, name), value = COALESCE(:value, value)
     WHERE id = :id`,
    { ':name': patch.name ?? null, ':value': patch.value ?? null, ':id': id },
  )
  persistDatabase()
}

export function deleteManualField(id: string): void {
  getDatabase().run(`DELETE FROM manual_fields WHERE id = :id`, { ':id': id })
  persistDatabase()
}

/** The projects with something written: an area or a field. */
export function listProjectsWithManual(): { projectId: string; name: string }[] {
  return rows(
    `SELECT id, name FROM projects
     WHERE id IN (
       SELECT project_id FROM manual_pages
       UNION SELECT project_id FROM manual_fields WHERE trim(name || value) <> ''
     )
     ORDER BY name`,
  ).map((r) => ({ projectId: String(r.id), name: String(r.name) }))
}

/** The Topics of an area, in the order they were linked. A deleted Topic drops out. */
export function listPageTopics(pageId: string): { id: string; title: string }[] {
  return rows(
    `SELECT t.id, t.title FROM manual_page_topics l JOIN temi t ON t.id = l.tema_id
     WHERE l.page_id = :id ORDER BY l.rowid`,
    { ':id': pageId },
  ).map((r) => ({ id: String(r.id), title: String(r.title) }))
}

export function linkTopic(pageId: string, temaId: string): void {
  getDatabase().run(
    `INSERT OR IGNORE INTO manual_page_topics (page_id, tema_id) VALUES (:page, :tema)`,
    { ':page': pageId, ':tema': temaId },
  )
  persistDatabase()
}

export function unlinkTopic(pageId: string, temaId: string): void {
  getDatabase().run(`DELETE FROM manual_page_topics WHERE page_id = :page AND tema_id = :tema`, {
    ':page': pageId,
    ':tema': temaId,
  })
  persistDatabase()
}

/** The areas of this Topic: linked in their field, or cited in their text. */
export function manualPagesCiting(temaId: string): ManualPage[] {
  return rows(
    `SELECT * FROM manual_pages
     WHERE id IN (SELECT page_id FROM manual_page_topics WHERE tema_id = :tema)
       OR instr(body, :address) > 0
     ORDER BY sort_order`,
    { ':tema': temaId, ':address': `(twice://tema/${temaId})` },
  ).map(mapPage)
}

/** Add a piece at the end of an area, and link its Topic to it. */
export function addTopicToManual(pageId: string, temaId: string, text: string): void {
  const page = getManualPage(pageId)
  if (!page) return
  updateManualPage(pageId, { body: [page.body.trimEnd(), text.trim()].filter(Boolean).join('\n\n') })
  linkTopic(pageId, temaId)
}

/** “Not needed”: the closing of this Topic is never asked about again. */
export function skipManualFor(temaId: string): void {
  getDatabase().run(`UPDATE temi SET manual_skipped = 1 WHERE id = :id`, { ':id': temaId })
  persistDatabase()
}

/** Whether to ask, when this Topic closes, for its piece of Knowledge. */
export function shouldAskForManual(temaId: string): boolean {
  const tema = rows(`SELECT manual_skipped FROM temi WHERE id = :id`, { ':id': temaId })[0]
  return !!tema && !tema.manual_skipped && manualPagesCiting(temaId).length === 0
}
