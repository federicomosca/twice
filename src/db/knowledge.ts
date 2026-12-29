/**
 * Knowledge of a project (“Manuale” in Italian): one page per area of the
 * software, saying how it works today and linking the Topics that made it so.
 */
import { allRows, deleteRow, insertRow, nextPlace, nowIso, oneRow, updateRow, write } from './rows'
import type { KnowledgeField, KnowledgePage } from './types'

/* ---------- Areas ---------- */

export function listKnowledgePages(projectId: string): KnowledgePage[] {
  return allRows(
    `SELECT * FROM knowledge_pages WHERE project_id = :projectId ORDER BY sort_order, created_at`,
    { projectId },
  )
}

export function listAllKnowledgePages(): (KnowledgePage & { project_name: string })[] {
  return allRows(
    `SELECT k.*, p.name AS project_name FROM knowledge_pages k
     JOIN projects p ON p.id = k.project_id ORDER BY p.name, k.sort_order`,
  )
}

export function getKnowledgePage(id: string): KnowledgePage | null {
  return oneRow(`SELECT * FROM knowledge_pages WHERE id = :id`, { id })
}

export function createKnowledgePage(project_id: string, title: string, body = ''): KnowledgePage {
  const now = nowIso()
  const id = insertRow('knowledge_pages', {
    project_id,
    title: title.trim(),
    body,
    sort_order: nextPlace('knowledge_pages WHERE project_id = :project_id', { project_id }),
    created_at: now,
    updated_at: now,
  })
  return getKnowledgePage(id)!
}

export function updateKnowledgePage(
  id: string,
  patch: Partial<Pick<KnowledgePage, 'title' | 'body'>>,
): void {
  updateRow('knowledge_pages', id, { ...patch, updated_at: nowIso() })
}

export function deleteKnowledgePage(id: string): void {
  deleteRow('knowledge_pages', id)
}

/* ---------- Properties ---------- */

export function listKnowledgeFields(projectId: string): KnowledgeField[] {
  return allRows(
    `SELECT id, name, value FROM knowledge_fields WHERE project_id = :projectId
     ORDER BY sort_order, rowid`,
    { projectId },
  )
}

export function createKnowledgeField(project_id: string, name = '', value = ''): string {
  const sort_order = nextPlace('knowledge_fields WHERE project_id = :project_id', { project_id })
  return insertRow('knowledge_fields', { project_id, name, value, sort_order })
}

export function updateKnowledgeField(
  id: string,
  patch: Partial<Pick<KnowledgeField, 'name' | 'value'>>,
): void {
  updateRow('knowledge_fields', id, patch)
}

export function deleteKnowledgeField(id: string): void {
  deleteRow('knowledge_fields', id)
}

/** The projects with something written: an area or a property. */
export function listProjectsWithKnowledge(): { projectId: string; name: string }[] {
  return allRows(
    `SELECT id AS projectId, name FROM projects
     WHERE id IN (
       SELECT project_id FROM knowledge_pages
       UNION SELECT project_id FROM knowledge_fields WHERE trim(name || value) <> ''
     )
     ORDER BY name`,
  )
}

/* ---------- Topics of an area ---------- */

/** In the order they were linked. */
export function listPageTopics(pageId: string): { id: string; title: string }[] {
  return allRows(
    `SELECT t.id, t.title FROM knowledge_page_topics l JOIN topics t ON t.id = l.topic_id
     WHERE l.page_id = :pageId ORDER BY l.rowid`,
    { pageId },
  )
}

export function linkTopic(pageId: string, topicId: string): void {
  write(
    `INSERT OR IGNORE INTO knowledge_page_topics (page_id, topic_id) VALUES (:pageId, :topicId)`,
    { pageId, topicId },
  )
}

export function unlinkTopic(pageId: string, topicId: string): void {
  write(`DELETE FROM knowledge_page_topics WHERE page_id = :pageId AND topic_id = :topicId`, {
    pageId,
    topicId,
  })
}

/** The areas of a Topic or an Item: linked in their field, or cited in their text. */
export function knowledgePagesCiting({ kind, id }: { kind: 'topic' | 'item'; id: string }): KnowledgePage[] {
  return allRows(
    `SELECT * FROM knowledge_pages
     WHERE id IN (SELECT page_id FROM knowledge_page_topics WHERE topic_id = :id)
       OR instr(body, :address) > 0
     ORDER BY sort_order`,
    { id, address: `(twice://${kind}/${id})` },
  )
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
  updateRow('topics', topicId, { knowledge_skipped: true })
}

/** Whether to ask, when this Topic closes, for its piece of Knowledge. */
export function shouldAskForKnowledge(topicId: string): boolean {
  const topic = oneRow(`SELECT knowledge_skipped FROM topics WHERE id = :topicId`, { topicId })
  return !!topic && !topic.knowledge_skipped && knowledgePagesCiting({ kind: 'topic', id: topicId }).length === 0
}
