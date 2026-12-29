/** Items: the single things to do, inside a Topic or directly in a project. */
import type { SqlValue } from 'sql.js'
import { v4 as uuid } from 'uuid'
import { clampDueToParent } from '../lib/calendarDates'
import { parseCrmArtifact } from '../lib/crmArtifact'
import { formatLocalStamp } from '../lib/formatDate'
import { tr } from '../lib/i18n/tr'
import { intToPriority, priorityToInt } from '../lib/itemPriority'
import { ITEM_LIST_ORDER_SQL, sortItems } from '../lib/itemSort'
import {
  defaultItemTypeForTopic,
  defaultStageForTopic,
  parseItemType,
} from '../lib/itemType'
import { getDatabase, persistDatabase } from './client'
import { deleteEntityDocuments, stampDocumentFlags } from './documents'
import { deleteAssignments } from './people'
import { getProject } from './projects'
import { deleteRelationsForItems } from './relations'
import { allRows, nowIso, oneRow } from './rows'
import { getTopic, mapDueDay, mapStage, stampTopicEndIfComplete } from './topics'
import type {
  CrmArtifact,
  Item,
  ItemPriority,
  ItemStatus,
  ItemType,
  Project,
  Topic,
  TopicStage,
} from './types'
import { getVaultEntityConfig } from './vaultConfig'

export function mapItem(r: Record<string, SqlValue>): Item {
  return {
    id: String(r.id),
    project_id: String(r.project_id),
    topic_id: r.topic_id == null ? null : String(r.topic_id),
    title: String(r.title),
    body: String(r.body ?? ''),
    status: String(r.status) as ItemStatus,
    item_type: parseItemType(r.item_type),
    stage: mapStage(r.stage),
    crm_artifact: parseCrmArtifact(r.crm_artifact),
    to_release: Number(r.to_release ?? 0) === 1,
    priority: intToPriority(Number(r.priority)),
    source_item_id: r.source_item_id == null ? null : String(r.source_item_id),
    start_at: r.start_at == null ? null : String(r.start_at),
    end_at: r.end_at == null ? null : String(r.end_at),
    start_date: mapDueDay(r.start_date),
    end_date: mapDueDay(r.end_date),
    due_at: mapDueDay(r.due_at),
    sort_order: r.sort_order == null ? null : Number(r.sort_order),
    dashboard_hidden: Number(r.dashboard_hidden ?? 0) === 1,
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  }
}

export function getItem(id: string): Item | null {
  const row = oneRow(`SELECT * FROM items WHERE id = :id`, { ':id': id })
  return row ? mapItem(row) : null
}

export function listItemsForProject(projectId: string): Item[] {
  const items = allRows(
    `SELECT * FROM items WHERE project_id = :pid ORDER BY ${ITEM_LIST_ORDER_SQL}`,
    { ':pid': projectId },
  ).map(mapItem)
  // Stage comes from Topic when callers group; flat list sorts without stage.
  return sortItems(items)
}

export function createItem(input: {
  project_id: string
  topic_id?: string | null
  title: string
  body?: string
  status?: ItemStatus
  item_type?: ItemType | null
  stage?: TopicStage | null
  crm_artifact?: CrmArtifact | null
  to_release?: boolean
  priority?: ItemPriority
  source_item_id?: string | null
  due_at?: string | null
}): Item {
  const db = getDatabase()
  const id = uuid()
  const created_at = nowIso()
  const topicId = input.topic_id ?? null
  const topic = topicId ? getTopic(topicId) : null
  const entity = getVaultEntityConfig()
  let itemType: ItemType | null
  if (input.item_type !== undefined) {
    itemType = input.item_type
  } else if (topic) {
    itemType = defaultItemTypeForTopic(topic.topic_type)
  } else {
    itemType = null
  }
  let stage: TopicStage | null
  if (input.stage !== undefined) {
    stage = input.stage
  } else if (topic) {
    stage = defaultStageForTopic(topic.stage)
  } else {
    stage = null
  }
  let priority: ItemPriority = 2
  if (input.priority !== undefined) {
    priority = input.priority
  } else if (topic && entity.topic_priority) {
    priority = topic.priority
  }
  db.run(
    `INSERT INTO items (
      id, project_id, topic_id, title, body, status,
      item_type, stage, crm_artifact, to_release, priority, source_item_id, start_at, end_at, start_date, end_date, due_at, dashboard_hidden, created_at, updated_at
    ) VALUES (
      :id, :project_id, :topic_id, :title, :body, :status,
      :item_type, :stage, :crm_artifact, :to_release, :priority, :source_item_id, :start_at, NULL, NULL, NULL, :due_at, :dashboard_hidden, :created_at, :updated_at
    )`,
    {
      ':id': id,
      ':project_id': input.project_id,
      ':topic_id': topicId,
      ':title': input.title.trim(),
      ':body': input.body ?? '',
      ':status': input.status ?? 'todo',
      ':item_type': itemType,
      ':stage': stage,
      ':crm_artifact': input.crm_artifact ?? null,
      ':to_release': input.to_release ? 1 : 0,
      ':priority': priorityToInt(priority),
      ':source_item_id': input.source_item_id ?? null,
      ':start_at': created_at,
      // Unless one is given, a new item takes the Topic's due date.
      ':due_at': clampDueToParent(
        input.due_at === undefined ? (topic?.due_at ?? null) : input.due_at,
        topic?.due_at ?? null,
      ),
      ':dashboard_hidden': topic?.dashboard_hidden ? 1 : 0,
      ':created_at': created_at,
      ':updated_at': created_at,
    },
  )
  persistDatabase()
  return getItem(id)!
}

/** Items not hidden from the team dashboard, with where they belong. */
export function listDashboardItems(): Array<{
  item: Item
  topic: Topic | null
  project: Project
}> {
  const items = allRows(
    `SELECT items.* FROM items
     JOIN projects ON projects.id = items.project_id
     WHERE items.dashboard_hidden = 0 AND projects.archived = 0`,
  ).map(mapItem)
  return sortItems(items).map((item) => ({
    item,
    topic: item.topic_id ? getTopic(item.topic_id) : null,
    project: getProject(item.project_id)!,
  }))
}

/** Save the order the user gave by dragging; it is not a content change. */
export function setItemOrder(ids: string[]): void {
  const db = getDatabase()
  ids.forEach((id, index) => {
    db.run(`UPDATE items SET sort_order = :sort_order WHERE id = :id`, {
      ':sort_order': index,
      ':id': id,
    })
  })
  persistDatabase()
}

export function updateItem(
  id: string,
  patch: Partial<
    Pick<
      Item,
      | 'title'
      | 'body'
      | 'status'
      | 'item_type'
      | 'stage'
      | 'crm_artifact'
      | 'to_release'
      | 'priority'
      | 'topic_id'
      | 'end_at'
      | 'due_at'
      | 'dashboard_hidden'
    >
  >,
): Item {
  const current = getItem(id)
  if (!current) throw new Error(tr('Item not found'))

  const next = {
    ...current,
    ...patch,
    updated_at: nowIso(),
    // Start = first time track (set once). End = marked Done (set once).
    start_date: current.start_date,
    end_date: current.end_date,
  }

  const parentTopic = next.topic_id ? getTopic(next.topic_id) : null
  next.due_at = clampDueToParent(
    patch.due_at !== undefined ? patch.due_at : current.due_at,
    parentTopic?.due_at ?? null,
  )

  if (patch.status === 'done' && !next.end_at) {
    next.end_at = nowIso()
  }
  if (patch.status === 'done' && !next.end_date) {
    next.end_date = formatLocalStamp()
  }
  if (patch.status === 'done' || patch.status === 'suspended') {
    // Done / suspended: priority does not apply — reset to lowest (3).
    next.priority = 3 satisfies ItemPriority
  }
  if (patch.status && patch.status !== 'done') {
    next.end_at = null
  }

  const db = getDatabase()
  db.run(
    `UPDATE items SET
      title = :title,
      body = :body,
      status = :status,
      item_type = :item_type,
      stage = :stage,
      crm_artifact = :crm_artifact,
      to_release = :to_release,
      priority = :priority,
      topic_id = :topic_id,
      end_at = :end_at,
      start_date = :start_date,
      end_date = :end_date,
      due_at = :due_at,
      dashboard_hidden = :dashboard_hidden,
      updated_at = :updated_at
     WHERE id = :id`,
    {
      ':id': id,
      ':title': next.title,
      ':body': next.body,
      ':status': next.status,
      ':item_type': next.item_type,
      ':stage': next.stage,
      ':crm_artifact': next.crm_artifact,
      ':to_release': next.to_release ? 1 : 0,
      ':priority': priorityToInt(next.priority),
      ':topic_id': next.topic_id,
      ':end_at': next.end_at,
      ':start_date': next.start_date,
      ':end_date': next.end_date,
      ':due_at': next.due_at,
      ':dashboard_hidden': next.dashboard_hidden ? 1 : 0,
      ':updated_at': next.updated_at,
    },
  )
  if (patch.status === 'done' && next.topic_id) {
    stampTopicEndIfComplete(next.topic_id, next.end_date ?? formatLocalStamp())
  }
  persistDatabase()
  return getItem(id)!
}

/** Delete a single item (time entries cascade; activity unlinks). */
export function deleteItem(id: string): void {
  if (!getItem(id)) throw new Error(tr('Item not found'))
  const db = getDatabase()
  db.run(
    `DELETE FROM entity_links WHERE owner_kind = 'item' AND owner_id = :id`,
    { ':id': id },
  )
  deleteRelationsForItems([id])
  deleteEntityDocuments('item', [id])
  deleteAssignments('item', [id])
  db.run(`DELETE FROM items WHERE id = :id`, { ':id': id })
  persistDatabase()
}

/** Move an item to a project + optional topic (null = Quick Item). */
export function moveItem(
  itemId: string,
  projectId: string,
  topicId: string | null,
): Item {
  const item = getItem(itemId)
  const project = getProject(projectId)
  if (!item) throw new Error(tr('Item not found'))
  if (!project) throw new Error(tr('Project not found'))
  if (topicId) {
    const topic = getTopic(topicId)
    if (!topic) throw new Error(tr('Topic not found'))
    if (topic.project_id !== projectId) {
      throw new Error(tr('Topic does not belong to target project'))
    }
  }
  if (item.project_id === projectId && item.topic_id === topicId) return item
  stampDocumentFlags({ itemId })
  const db = getDatabase()
  db.run(
    `UPDATE items SET project_id = :project_id, topic_id = :topic_id, updated_at = :updated_at WHERE id = :id`,
    {
      ':project_id': projectId,
      ':topic_id': topicId,
      ':updated_at': nowIso(),
      ':id': itemId,
    },
  )
  persistDatabase()
  return getItem(itemId)!
}
