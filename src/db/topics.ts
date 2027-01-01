/** Topics: the goals of a project, reached through their Items. */
import { clampDueToParent, normalizeCalendarDateTime } from '../lib/calendarDates'
import { sortTopics } from '../lib/sort'
import { allRows, countRows, insertRow, nowIso, oneRow, updateRow, write } from './rows'
import type { Item, Topic } from './types'
import { getVaultEntityConfig } from './vaultConfig'

/** Old vaults have `mixed`, for no type in particular. */
export const mapType = (type: string | null) => (type === 'mixed' ? null : type || null)

export const mapTopic = (row: Topic): Topic => ({
  ...row,
  stage: row.stage || null,
  topic_type: mapType(row.topic_type),
  start_date: normalizeCalendarDateTime(row.start_date),
  end_date: normalizeCalendarDateTime(row.end_date),
  due_at: normalizeCalendarDateTime(row.due_at),
  dashboard_hidden: Boolean(row.dashboard_hidden),
  dashboard_notes: Boolean(row.dashboard_notes),
})

export function getTopic(id: string): Topic | null {
  const row = oneRow<Topic>(`SELECT * FROM topics WHERE id = :id`, { id })
  return row && mapTopic(row)
}

export function listTopicsForProject(id: string): Topic[] {
  return sortTopics(allRows<Topic>(`SELECT * FROM topics WHERE project_id = :id`, { id }).map(mapTopic))
}

export function createTopic(project_id: string, title: string, notes = ''): Topic {
  const now = nowIso()
  const config = getVaultEntityConfig()
  const id = insertRow('topics', {
    project_id,
    title: title.trim(),
    notes,
    stage: 'development',
    dashboard_hidden: config.dashboard_hide_new,
    dashboard_notes: config.dashboard_show_notes,
    created_at: now,
    updated_at: now,
  })
  return getTopic(id)!
}

export type TopicPatch = Partial<
  Pick<
    Topic,
    | 'title'
    | 'notes'
    | 'stage'
    | 'topic_type'
    | 'due_at'
    | 'priority'
    | 'dashboard_hidden'
    | 'dashboard_notes'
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

/** With its last Item done a Topic ends, once: true when it is now. */
export function endTopicIfComplete(id: string, end_date: string): boolean {
  if (getTopic(id)?.end_date) return false
  if (countRows(`items WHERE topic_id = :id AND status <> 'done'`, { id }) > 0) return false
  updateRow('topics', id, { end_date, updated_at: nowIso() })
  return true
}
