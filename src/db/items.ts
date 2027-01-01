/** Items: the single things to do, inside a Topic or directly in a project. */
import { clampDueToParent, normalizeCalendarDateTime } from '../lib/calendarDates'
import { formatLocalStamp } from '../lib/formatDate'
import { tr } from '../lib/i18n/tr'
import { sortItems } from '../lib/sort'
import { allRows, insertRow, nowIso, oneRow, updateRow } from './rows'
import { endTopicIfComplete, getTopic, mapType } from './topics'
import type { Item } from './types'
import { getVaultEntityConfig } from './vaultConfig'

export const mapItem = (row: Item): Item => ({
  ...row,
  item_type: mapType(row.item_type),
  stage: row.stage || null,
  crm_artifact: row.crm_artifact || null,
  to_release: Boolean(row.to_release),
  start_date: normalizeCalendarDateTime(row.start_date),
  end_date: normalizeCalendarDateTime(row.end_date),
  due_at: normalizeCalendarDateTime(row.due_at),
  dashboard_hidden: Boolean(row.dashboard_hidden),
  dashboard_notes: Boolean(row.dashboard_notes),
})

export function getItem(id: string): Item | null {
  const row = oneRow<Item>(`SELECT * FROM items WHERE id = :id`, { id })
  return row && mapItem(row)
}

export function listItemsForProject(id: string): Item[] {
  return sortItems(allRows<Item>(`SELECT * FROM items WHERE project_id = :id`, { id }).map(mapItem))
}

type NewItem = Pick<Item, 'project_id' | 'title'> &
  Partial<
    Pick<
      Item,
      | 'topic_id'
      | 'body'
      | 'status'
      | 'item_type'
      | 'stage'
      | 'crm_artifact'
      | 'to_release'
      | 'priority'
      | 'due_at'
    >
  >

export function createItem(input: NewItem): Item {
  const topic = input.topic_id ? getTopic(input.topic_id) : null
  const config = getVaultEntityConfig()
  // What is not said comes from the Topic.
  const {
    item_type = topic?.topic_type,
    stage = topic?.stage,
    due_at = topic?.due_at,
    priority = config.topic_priority ? topic?.priority : undefined,
  } = input
  const now = nowIso()
  const id = insertRow('items', {
    status: 'todo',
    ...input,
    title: input.title.trim(),
    item_type,
    stage,
    priority,
    due_at: clampDueToParent(due_at, topic?.due_at),
    dashboard_hidden: topic?.dashboard_hidden ?? config.dashboard_hide_new,
    dashboard_notes: config.dashboard_show_notes,
    created_at: now,
    updated_at: now,
  })
  return getItem(id)!
}

export type ItemPatch = Partial<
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
    | 'due_at'
    | 'dashboard_hidden'
    | 'dashboard_notes'
  >
>

/** Returns the Topic that has just ended, if this was the last of its Items to do. */
export function updateItem(id: string, patch: ItemPatch): string | null {
  const item = getItem(id)
  if (!item) throw new Error(tr('Item not found'))
  const { status } = patch
  const { topic_id, due_at } = { ...item, ...patch }
  const changes: ItemPatch & Partial<Pick<Item, 'end_at' | 'end_date'>> = {
    ...patch,
    due_at: clampDueToParent(due_at, topic_id && getTopic(topic_id)?.due_at),
  }
  if (status) changes.end_at = status === 'done' ? (item.end_at ?? nowIso()) : null
  // The day it was done the first time: it does not change any more.
  if (status === 'done') changes.end_date = item.end_date ?? formatLocalStamp()
  // Only what is still to do has a priority.
  if (status === 'done' || status === 'suspended') changes.priority = 3
  updateRow('items', id, { ...changes, updated_at: nowIso() })
  if (!changes.end_date || !topic_id) return null
  return endTopicIfComplete(topic_id, changes.end_date) ? topic_id : null
}
