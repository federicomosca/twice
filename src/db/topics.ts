/** Topics (table `topics`). */
import type { SqlValue } from 'sql.js'
import { v4 as uuid } from 'uuid'
import { clampDueToParent, normalizeCalendarDateTime } from '../lib/calendarDates'
import { formatLocalStamp } from '../lib/formatDate'
import { tr } from '../lib/i18n/tr'
import { intToPriority, priorityToInt } from '../lib/itemPriority'
import { sortTopics } from '../lib/itemSort'
import { isTopicComplete } from '../lib/itemStatus'
import { parseTopicType } from '../lib/itemType'
import { deleteBookPageLinks } from './books'
import { getDatabase, persistDatabase } from './client'
import { deleteEntityDocuments, stampDocumentFlags } from './documents'
import { deleteAssignments } from './people'
import { getProject } from './projects'
import { deleteRelationsForItems } from './relations'
import { allRows, nowIso, oneRow } from './rows'
import type { Topic, TopicStage } from './types'

export function mapStage(v: SqlValue): TopicStage | null {
  if (v == null || v === '') return null
  const s = String(v).trim()
  return s || null
}

export function mapDueDay(v: SqlValue): string | null {
  if (v == null || v === '') return null
  return normalizeCalendarDateTime(String(v))
}

export function mapTopic(r: Record<string, SqlValue>): Topic {
  const created_at = String(r.created_at)
  const updated = r.updated_at == null || r.updated_at === '' ? created_at : String(r.updated_at)
  return {
    id: String(r.id),
    project_id: String(r.project_id),
    title: String(r.title),
    notes: String(r.notes ?? ''),
    stage: mapStage(r.stage),
    topic_type: parseTopicType(r.topic_type),
    priority: intToPriority(Number(r.priority ?? 2)),
    start_date: mapDueDay(r.start_date),
    end_date: mapDueDay(r.end_date),
    due_at: mapDueDay(r.due_at),
    dashboard_hidden: Number(r.dashboard_hidden ?? 0) === 1,
    created_at,
    updated_at: updated,
  }
}

export function getTopic(id: string): Topic | null {
  const row = oneRow(`SELECT * FROM topics WHERE id = :id`, { ':id': id })
  return row ? mapTopic(row) : null
}

export function listTopicsForProject(projectId: string): Topic[] {
  return sortTopics(
    allRows(
      `SELECT * FROM topics WHERE project_id = :pid ORDER BY created_at DESC`,
      { ':pid': projectId },
    ).map(mapTopic),
  )
}

export function countTopicChildren(topicId: string): { items: number } {
  const items = Number(
    allRows(`SELECT COUNT(*) AS n FROM items WHERE topic_id = :id`, {
      ':id': topicId,
    })[0]?.n ?? 0,
  )
  return { items }
}

export function createTopic(
  project_id: string,
  title: string,
  notes = '',
  due_at: string | null = null,
): Topic {
  const db = getDatabase()
  const id = uuid()
  const created_at = nowIso()
  db.run(
    `INSERT INTO topics (id, project_id, title, notes, stage, priority, due_at, created_at, updated_at)
     VALUES (:id, :project_id, :title, :notes, :stage, :priority, :due_at, :created_at, :updated_at)`,
    {
      ':id': id,
      ':project_id': project_id,
      ':title': title.trim(),
      ':notes': notes,
      ':stage': 'development',
      ':priority': priorityToInt(2),
      ':due_at': normalizeCalendarDateTime(due_at),
      ':created_at': created_at,
      ':updated_at': created_at,
    },
  )
  persistDatabase()
  return getTopic(id)!
}

export function updateTopic(
  id: string,
  patch: Partial<
    Pick<
      Topic,
      | 'title'
      | 'notes'
      | 'stage'
      | 'topic_type'
      | 'due_at'
      | 'priority'
      | 'dashboard_hidden'
    >
  >,
): Topic {
  const current = getTopic(id)
  if (!current) throw new Error(tr('Topic not found'))
  const next = { ...current, ...patch, updated_at: nowIso() }
  if (next.topic_type === 'mixed') next.topic_type = null
  // Type inherit is create-only (createItem). Do not rewrite child item_type.
  // Start / end are auto (first track / all items Done) — ignore editor patches.
  next.start_date = current.start_date
  next.end_date = current.end_date
  next.due_at = normalizeCalendarDateTime(next.due_at)
  const db = getDatabase()
  db.run(
    `UPDATE topics SET title = :title, notes = :notes, stage = :stage, topic_type = :topic_type, priority = :priority, start_date = :start_date, end_date = :end_date, due_at = :due_at, dashboard_hidden = :dashboard_hidden, updated_at = :updated_at WHERE id = :id`,
    {
      ':id': id,
      ':title': next.title,
      ':notes': next.notes,
      ':stage': next.stage,
      ':topic_type': next.topic_type,
      ':priority': priorityToInt(next.priority),
      ':start_date': next.start_date,
      ':end_date': next.end_date,
      ':due_at': next.due_at,
      ':dashboard_hidden': next.dashboard_hidden ? 1 : 0,
      ':updated_at': next.updated_at,
    },
  )
  if (patch.dashboard_hidden !== undefined) {
    // The Topic switch covers every item in it; single items can still differ.
    db.run(`UPDATE items SET dashboard_hidden = :dashboard_hidden WHERE topic_id = :id`, {
      ':dashboard_hidden': next.dashboard_hidden ? 1 : 0,
      ':id': id,
    })
  }
  clampItemsDueToTopic(id, next.due_at)
  persistDatabase()
  return getTopic(id)!
}

function clampItemsDueToTopic(topicId: string, topicDue: string | null): void {
  const max = normalizeCalendarDateTime(topicDue)
  if (!max) return
  const db = getDatabase()
  const rows = allRows(`SELECT id, due_at FROM items WHERE topic_id = :id`, {
    ':id': topicId,
  })
  for (const row of rows) {
    const current = mapDueDay(row.due_at)
    const clamped = clampDueToParent(current, max)
    if (clamped !== current) {
      db.run(`UPDATE items SET due_at = :due WHERE id = :id`, {
        ':due': clamped,
        ':id': row.id,
      })
    }
  }
}

/** Set by the app, to react when the last Item of a Topic is marked Done. */
export const topicClosed = {
  notify: (_topicId: string): void => {},
}

export function stampTopicEndIfComplete(topicId: string, stampAt: string): void {
  const topic = getTopic(topicId)
  if (!topic || topic.end_date) return
  const items = allRows(`SELECT status FROM items WHERE topic_id = :id`, {
    ':id': topicId,
  }).map((r) => ({ status: String(r.status) }))
  if (!isTopicComplete(items)) return
  const stamp = normalizeCalendarDateTime(stampAt) ?? formatLocalStamp()
  getDatabase().run(
    `UPDATE topics SET end_date = :day, updated_at = :updated WHERE id = :id`,
    {
      ':day': stamp,
      ':updated': nowIso(),
      ':id': topicId,
    },
  )
  topicClosed.notify(topicId)
}

/** Delete topic and its items (time entries cascade). */
export function deleteTopic(id: string): void {
  if (!getTopic(id)) throw new Error(tr('Topic not found'))
  const db = getDatabase()
  const itemIds = allRows(`SELECT id FROM items WHERE topic_id = :id`, {
    ':id': id,
  }).map((r) => String(r.id))
  db.run(
    `DELETE FROM entity_links WHERE owner_kind = 'topic' AND owner_id = :id`,
    { ':id': id },
  )
  for (const itemId of itemIds) {
    db.run(
      `DELETE FROM entity_links WHERE owner_kind = 'item' AND owner_id = :id`,
      { ':id': itemId },
    )
  }
  deleteRelationsForItems(itemIds)
  deleteEntityDocuments('topic', [id])
  deleteBookPageLinks('topic', [id])
  deleteEntityDocuments('item', itemIds)
  deleteAssignments('topic', [id])
  deleteAssignments('item', itemIds)
  db.run(`DELETE FROM items WHERE topic_id = :id`, { ':id': id })
  db.run(`DELETE FROM topics WHERE id = :id`, { ':id': id })
  persistDatabase()
}

/** Move a topic (and its items) to another project. */
export function moveTopic(topicId: string, projectId: string): Topic {
  const topic = getTopic(topicId)
  const project = getProject(projectId)
  if (!topic) throw new Error(tr('Topic not found'))
  if (!project) throw new Error(tr('Project not found'))
  if (topic.project_id === projectId) return topic
  stampDocumentFlags({ topicId })
  const db = getDatabase()
  db.run(`UPDATE topics SET project_id = :project_id, updated_at = :updated_at WHERE id = :id`, {
    ':project_id': projectId,
    ':updated_at': nowIso(),
    ':id': topicId,
  })
  db.run(
    `UPDATE items SET project_id = :project_id, updated_at = :updated_at WHERE topic_id = :topic_id`,
    {
      ':project_id': projectId,
      ':updated_at': nowIso(),
      ':topic_id': topicId,
    },
  )
  persistDatabase()
  return getTopic(topicId)!
}

export function getLatestTopicForProject(projectId: string): Topic | null {
  const rows = allRows(
    `SELECT * FROM topics WHERE project_id = :project_id ORDER BY created_at DESC LIMIT 1`,
    { ':project_id': projectId },
  )
  return rows[0] ? mapTopic(rows[0]) : null
}
