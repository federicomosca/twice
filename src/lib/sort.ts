/** The order of everything shown in a list. */
import type { Item, ItemStatus, Project, Topic } from '../db/types'
import type { ItemListSortPref } from './appPrefs'
import { STATUS_ORDER, topicStatus } from './itemStatus'

/**
 * Two texts as in a dictionary: case and accents do not count. `localeCompare`
 * gives the same result 70 times slower, as it prepares the rules at each call.
 */
export const compareText = new Intl.Collator(undefined, { sensitivity: 'base' }).compare

export const byName = (a: { name: string }, b: { name: string }) => compareText(a.name, b.name)

/** Two ISO dates, the older first. */
export const compareDates = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/* ---------- Projects ---------- */

/** The Hot ones first, in the order the user gave them; then by name. */
export function compareProjects(a: Project, b: Project): number {
  return (
    Number(b.hot) - Number(a.hot) ||
    (a.hot ? a.hot_sort_order - b.hot_sort_order : 0) ||
    byName(a, b)
  )
}

/* ---------- Topics ---------- */

/** DEV, UAT, PROD, then any other stage, then none. */
function stageRank(stage: string | null): number {
  if (!stage) return 4
  const known = ['development', 'testing', 'production'].indexOf(stage)
  return known < 0 ? 3 : known
}

/** By priority, then by stage, then from the last changed. */
function compareTopics(a: Topic, b: Topic): number {
  return (
    a.priority - b.priority ||
    stageRank(a.stage) - stageRank(b.stage) ||
    compareDates(b.updated_at, a.updated_at) ||
    compareText(a.title, b.title)
  )
}

export function sortTopics<T extends Topic>(topics: T[]): T[] {
  return [...topics].sort(compareTopics)
}

/** What a Topic looks like, in the order of a project: what is closed or empty at the end. */
const TOPIC_ORDER = ['todo', 'in_progress', 'done_pending', 'suspended', 'done', undefined]

/** Inside a project the Topics are by status. */
export function sortTopicsInProject<T extends Topic & { items: Item[] }>(topics: T[]): T[] {
  const rank = new Map(
    topics.map((topic) => [topic, TOPIC_ORDER.indexOf(topicStatus(topic.items))]),
  )
  return [...topics].sort((a, b) => rank.get(a)! - rank.get(b)! || compareTopics(a, b))
}

/* ---------- Items ---------- */

const STATUS_RANK = Object.fromEntries(
  STATUS_ORDER.map((status, index) => [status, index]),
) as Record<ItemStatus, number>

export const compareStatus = (a: Item, b: Item) => STATUS_RANK[a.status] - STATUS_RANK[b.status]

/** When a done Item was completed; when any other was last changed. */
const itemDate = (item: Item) => (item.status === 'done' && item.end_at) || item.updated_at

/**
 * By status. Then the done ones from the last completed; the others by
 * priority, by the stage of their Topic and from the last changed.
 */
export function compareItems(
  a: Item,
  b: Item,
  stageA: string | null = null,
  stageB: string | null = null,
): number {
  return (
    compareStatus(a, b) ||
    (a.status === 'done'
      ? 0
      : a.priority - b.priority || stageRank(stageA) - stageRank(stageB)) ||
    compareDates(itemDate(b), itemDate(a)) ||
    compareText(a.title, b.title)
  )
}

export function sortItems(items: Item[]): Item[] {
  return [...items].sort((a, b) => compareItems(a, b))
}

/** The built-in types, then those of the user, then none. */
function typeRank(type: string | null): number {
  if (!type) return 99
  const known = ['analysis', 'bug_fix', 'cr', 'evo'].indexOf(type)
  return known < 0 ? 50 : known
}

const BY_FIELD: Record<
  Exclude<ItemListSortPref['field'], 'status' | 'manual'>,
  (a: Item, b: Item) => number
> = {
  priority: (a, b) => a.priority - b.priority,
  type: (a, b) => typeRank(a.item_type) - typeRank(b.item_type),
  created: (a, b) => compareDates(a.created_at, b.created_at),
  modified: (a, b) => compareDates(a.updated_at, b.updated_at),
  name: (a, b) => compareText(a.title, b.title),
}

/** The Items in the order chosen above their list. */
export function sortListedItems(items: Item[], { field, dir }: ItemListSortPref): Item[] {
  if (field === 'status') {
    const sorted = sortItems(items)
    return dir === 'desc' ? sorted.reverse() : sorted
  }
  if (field === 'manual') {
    // Inside each status; the Items never dragged follow, in the usual order.
    const place = (item: Item) => item.sort_order ?? Number.MAX_SAFE_INTEGER
    return [...items].sort(
      (a, b) => compareStatus(a, b) || place(a) - place(b) || compareItems(a, b),
    )
  }
  const compare = BY_FIELD[field]
  const sign = dir === 'desc' ? -1 : 1
  return [...items].sort(
    (a, b) =>
      sign * compare(a, b) ||
      compareText(a.title, b.title) ||
      compareDates(a.created_at, b.created_at),
  )
}

/** `ids` with `id` one place up or down; the same when there is none. */
export function moveByOne(ids: string[], id: string, direction: 'up' | 'down'): string[] {
  return moveInOrder(ids, id, ids[ids.indexOf(id) + (direction === 'up' ? -1 : 1)])
}

/** `ids` with `id` moved to the place `targetId` holds. */
export function moveInOrder(ids: string[], id: string, targetId: string): string[] {
  const to = ids.indexOf(targetId)
  if (to < 0 || !ids.includes(id)) return ids
  const next = ids.filter((x) => x !== id)
  next.splice(to, 0, id)
  return next
}
