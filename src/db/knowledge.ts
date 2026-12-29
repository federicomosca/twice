/**
 * Knowledge of a project (“Manuale” in Italian): one page per area of the
 * software, saying how it works today and linking the Topics that made it so.
 */
import type { SqlValue } from 'sql.js'
import { v4 as uuid } from 'uuid'
import { getDatabase, persistDatabase } from './client'
import { allRows, nowIso } from './rows'
import type { KnowledgeField, KnowledgePage } from './types'

const mapPage = (r: Record<string, SqlValue>): KnowledgePage => ({
  id: String(r.id),
  project_id: String(r.project_id),
  title: String(r.title),
  body: String(r.body),
  updated_at: String(r.updated_at),
})

export function listKnowledgePages(projectId: string): KnowledgePage[] {
  return allRows(
    `SELECT * FROM knowledge_pages WHERE project_id = :pid ORDER BY sort_order, created_at`,
    { ':pid': projectId },
  ).map(mapPage)
}

export function listAllKnowledgePages(): (KnowledgePage & { project_name: string })[] {
  return allRows(
    `SELECT m.*, p.name AS project_name FROM knowledge_pages m
     JOIN projects p ON p.id = m.project_id ORDER BY p.name, m.sort_order`,
  ).map((r) => ({ ...mapPage(r), project_name: String(r.project_name) }))
}

export function getKnowledgePage(id: string): KnowledgePage | null {
  const found = allRows(`SELECT * FROM knowledge_pages WHERE id = :id`, { ':id': id })[0]
  return found ? mapPage(found) : null
}

export function createKnowledgePage(projectId: string, title: string, body = ''): KnowledgePage {
  const id = uuid()
  const at = nowIso()
  getDatabase().run(
    `INSERT INTO knowledge_pages (id, project_id, title, body, sort_order, created_at, updated_at)
     VALUES (:id, :pid, :title, :body,
       (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM knowledge_pages WHERE project_id = :pid), :at, :at)`,
    { ':id': id, ':pid': projectId, ':title': title.trim(), ':body': body, ':at': at },
  )
  persistDatabase()
  return getKnowledgePage(id)!
}

export function updateKnowledgePage(id: string, patch: { title?: string; body?: string }): void {
  const page = getKnowledgePage(id)
  if (!page) return
  getDatabase().run(
    `UPDATE knowledge_pages SET title = :title, body = :body, updated_at = :at WHERE id = :id`,
    { ':title': patch.title ?? page.title, ':body': patch.body ?? page.body, ':at': nowIso(), ':id': id },
  )
  persistDatabase()
}

export function deleteKnowledgePage(id: string): void {
  getDatabase().run(`DELETE FROM knowledge_page_topics WHERE page_id = :id`, { ':id': id })
  getDatabase().run(`DELETE FROM knowledge_pages WHERE id = :id`, { ':id': id })
  persistDatabase()
}

export function listKnowledgeFields(projectId: string): KnowledgeField[] {
  return allRows(
    `SELECT id, name, value FROM knowledge_fields WHERE project_id = :pid ORDER BY sort_order, rowid`,
    { ':pid': projectId },
  ).map((r) => ({ id: String(r.id), name: String(r.name), value: String(r.value) }))
}

export function createKnowledgeField(projectId: string, name = '', value = ''): string {
  const id = uuid()
  getDatabase().run(
    `INSERT INTO knowledge_fields (id, project_id, name, value, sort_order)
     VALUES (:id, :pid, :name, :value,
       (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM knowledge_fields WHERE project_id = :pid))`,
    { ':id': id, ':pid': projectId, ':name': name, ':value': value },
  )
  persistDatabase()
  return id
}

export function updateKnowledgeField(id: string, patch: { name?: string; value?: string }): void {
  getDatabase().run(
    `UPDATE knowledge_fields SET name = COALESCE(:name, name), value = COALESCE(:value, value)
     WHERE id = :id`,
    { ':name': patch.name ?? null, ':value': patch.value ?? null, ':id': id },
  )
  persistDatabase()
}

export function deleteKnowledgeField(id: string): void {
  getDatabase().run(`DELETE FROM knowledge_fields WHERE id = :id`, { ':id': id })
  persistDatabase()
}

/** The projects with something written: an area or a field. */
export function listProjectsWithKnowledge(): { projectId: string; name: string }[] {
  return allRows(
    `SELECT id, name FROM projects
     WHERE id IN (
       SELECT project_id FROM knowledge_pages
       UNION SELECT project_id FROM knowledge_fields WHERE trim(name || value) <> ''
     )
     ORDER BY name`,
  ).map((r) => ({ projectId: String(r.id), name: String(r.name) }))
}

/** The Topics of an area, in the order they were linked. A deleted Topic drops out. */
export function listPageTopics(pageId: string): { id: string; title: string }[] {
  return allRows(
    `SELECT t.id, t.title FROM knowledge_page_topics l JOIN topics t ON t.id = l.topic_id
     WHERE l.page_id = :id ORDER BY l.rowid`,
    { ':id': pageId },
  ).map((r) => ({ id: String(r.id), title: String(r.title) }))
}

export function linkTopic(pageId: string, topicId: string): void {
  getDatabase().run(
    `INSERT OR IGNORE INTO knowledge_page_topics (page_id, topic_id) VALUES (:page, :topic)`,
    { ':page': pageId, ':topic': topicId },
  )
  persistDatabase()
}

export function unlinkTopic(pageId: string, topicId: string): void {
  getDatabase().run(`DELETE FROM knowledge_page_topics WHERE page_id = :page AND topic_id = :topic`, {
    ':page': pageId,
    ':topic': topicId,
  })
  persistDatabase()
}

/** The areas of this Topic: linked in their field, or cited in their text. */
export function knowledgePagesCiting(topicId: string): KnowledgePage[] {
  return allRows(
    `SELECT * FROM knowledge_pages
     WHERE id IN (SELECT page_id FROM knowledge_page_topics WHERE topic_id = :topic)
       OR instr(body, :address) > 0
     ORDER BY sort_order`,
    { ':topic': topicId, ':address': `(twice://topic/${topicId})` },
  ).map(mapPage)
}

/** Add a piece at the end of an area, and link its Topic to it. */
export function addTopicToKnowledge(pageId: string, topicId: string, text: string): void {
  const page = getKnowledgePage(pageId)
  if (!page) return
  updateKnowledgePage(pageId, { body: [page.body.trimEnd(), text.trim()].filter(Boolean).join('\n\n') })
  linkTopic(pageId, topicId)
}

/** “Not needed”: the closing of this Topic is never asked about again. */
export function skipKnowledgeFor(topicId: string): void {
  getDatabase().run(`UPDATE topics SET knowledge_skipped = 1 WHERE id = :id`, { ':id': topicId })
  persistDatabase()
}

/** Whether to ask, when this Topic closes, for its piece of Knowledge. */
export function shouldAskForKnowledge(topicId: string): boolean {
  const topic = allRows(`SELECT knowledge_skipped FROM topics WHERE id = :id`, { ':id': topicId })[0]
  return !!topic && !topic.knowledge_skipped && knowledgePagesCiting(topicId).length === 0
}
