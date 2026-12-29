/** Topics: the goals of a project, reached through their Items. */
import { clampDueToParent, normalizeCalendarDateTime } from '../lib/calendarDates'
import { parseItemType } from '../lib/itemType'
import { sortTopics } from '../lib/sort'
import { allRows, countRows, insertRow, nowIso, oneRow, updateRow, write } from './rows'
import type { Item, Topic } from './types'

export const mapTopic = (row: Topic): Topic => ({
  ...row,
  stage: row.stage || null,
  topic_type: parseItemType(row.topic_type),
  start_date: normalizeCalendarDateTime(row.start_date),
  end_date: normalizeCalendarDateTime(row.end_date),
  due_at: normalizeCalendarDateTime(row.due_at),
  dashboard_hidden: Boolean(row.dashboard_hidden),
})

export function getTopic(id: string): Topic | null {
  const row = oneRow<Topic>(`SELECT * FROM topics WHERE id = :id`, { id })
  return row && mapTopic(row)
}

export function listTopicsForProject(id: string): Topic[] {
  return sortTopics(allRows<Topic>(`SELECT * FROM topics WHERE project_id = :id`, { id }).map(mapTopic))
}

export function createTopic(
  project_id: string,
  title: string,
  notes = '',
  due_at: string | null = null,
): Topic {
  const now = nowIso()
  const id = insertRow('topics', {
    project_id,
    title: title.trim(),
    notes,
    stage: 'development',
    due_at: normalizeCalendarDateTime(due_at),
    created_at: now,
    updated_at: now,
  })
  return getTopic(id)!
}

export type TopicPatch = Partial<
  Pick<
    Topic,
    'title' | 'notes' | 'stage' | 'topic_type' | 'due_at' | 'priority' | 'dashboard_hidden'
  >
>

export function updateTopic(id: string, patch: TopicPatch): void {
  const { dashboard_hidden } = patch
  const due_at = patch.due_at && normalizeCalendarDateTime(patch.due_at)
  updateRow('topics', id, { ...patch, due_at, updated_at: nowIso() })
  if (dashboard_hidden !== undefined) {
    // The Topic switch covers every Item in it; single Items can still differ.
    write(`UPDATE items SET dashboard_hidden = :dashboard_hidden WHERE topic_id = :id`, {
      id,
      dashboard_hidden,
    })
  }
  if (due_at) {
    for (const item of allRows<Item>(`SELECT id, due_at FROM items WHERE topic_id = :id`, { id })) {
      updateRow('items', item.id, { due_at: clampDueToParent(item.due_at, due_at) })
    }
  }
}

/** Set by the app, to react when the last Item of a Topic is marked Done. */
export const topicClosed = {
  notify: (_topicId: string): void => {},
}

/** With its last Item done a Topic ends, once. */
export function endTopicIfComplete(id: string, end_date: string): void {
  if (getTopic(id)?.end_date) return
  if (countRows(`items WHERE topic_id = :id AND status <> 'done'`, { id }) > 0) return
  updateRow('topics', id, { end_date, updated_at: nowIso() })
  topicClosed.notify(id)
}
