import { DEFAULT_ITEM_PRIORITY, priorityToInt } from './itemPriority'
import { ITEM_STATUS_LIST_ORDER } from './itemStatus'
import type {
  Item,
  ItemPriority,
  ItemStatus,
  ItemType,
  Topic,
  TopicStage,
} from '../db/types'
import type { ItemListSortPref } from './appPrefs'

/** Pipeline stage order: DEV → UAT → Prod → custom → unset. */
function stageSortKey(stage: TopicStage | null | undefined): number {
  if (stage === 'development') return 0
  if (stage === 'testing') return 1
  if (stage === 'production') return 2
  if (stage) return 3
  return 4
}

/**
 * Stored priority for sort: 1 = top, 2 = default, 3 = lowest.
 * Ascending puts top first (1 before 2 before 3).
 */
function prioritySortKey(priority: ItemPriority | null | undefined): number {
  return priorityToInt(priority ?? DEFAULT_ITEM_PRIORITY)
}

/** Latest of created/updated ISO timestamps (lexicographic ISO compares safely). */
function itemActivityAt(item: Pick<Item, 'created_at' | 'updated_at'>): string {
  const created = item.created_at || ''
  const updated = item.updated_at || ''
  return updated > created ? updated : created
}

/**
 * Time that orders an item inside its status sub-group: Done by completion
 * (`end_at`, so a later stage change never reorders it), everything else by
 * last modification (`updated_at`). ISO timestamps compare lexicographically.
 */
function itemSubgroupAt(
  item: Pick<Item, 'status' | 'created_at' | 'updated_at'> & {
    end_at?: string | null
  },
): string {
  const modified = item.updated_at || item.created_at || ''
  if (item.status === 'done') return item.end_at || modified
  return modified
}

export type ItemSortable = Pick<
  Item,
  'title' | 'priority' | 'created_at' | 'updated_at' | 'status'
> & {
  /** Completion time; Done items sort by it (falls back to updated_at). */
  end_at?: Item['end_at']
  /** Required for type-field sort on Topic/Project lists. */
  item_type?: Item['item_type']
  /** Position given by dragging (manual sort). */
  sort_order?: Item['sort_order']
}

const STATUS_RANK: Record<ItemStatus, number> = Object.fromEntries(
  ITEM_STATUS_LIST_ORDER.map((status, index) => [status, index]),
) as Record<ItemStatus, number>

const TYPE_RANK: Record<string, number> = {
  analysis: 0,
  bug_fix: 1,
  cr: 2,
  evo: 3,
}

/**
 * Shared item order: status (in progress → todo → suspended → done), then
 * inside each status group:
 * - Done: completion time (newest first) → name. Priority does not apply.
 * - Others: priority (1→3) → stage → last modified (newest first) → name.
 */
export function compareItems(
  a: ItemSortable,
  b: ItemSortable,
  stageA: TopicStage | null | undefined = null,
  stageB: TopicStage | null | undefined = null,
): number {
  const byStatus = STATUS_RANK[a.status] - STATUS_RANK[b.status]
  if (byStatus !== 0) return byStatus

  if (a.status === 'done') {
    const doneA = itemSubgroupAt(a)
    const doneB = itemSubgroupAt(b)
    if (doneA !== doneB) return doneB.localeCompare(doneA)
    return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
  }

  // Top priority first: 1 before 2 before 3 (ASC).
  const byPriority = prioritySortKey(a.priority) - prioritySortKey(b.priority)
  if (byPriority !== 0) return byPriority

  const byStage = stageSortKey(stageA) - stageSortKey(stageB)
  if (byStage !== 0) return byStage

  // Most recently modified first.
  const actA = itemSubgroupAt(a)
  const actB = itemSubgroupAt(b)
  if (actA !== actB) return actB.localeCompare(actA)

  return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
}

/** Sort a copy of `items` with optional per-item topic stage. */
export function sortItems<T extends ItemSortable>(
  items: T[],
  getStage?: (item: T) => TopicStage | null | undefined,
): T[] {
  return [...items].sort((a, b) =>
    compareItems(a, b, getStage?.(a) ?? null, getStage?.(b) ?? null),
  )
}

function typeSortKey(type: ItemType | null | undefined): number {
  if (!type) return 99
  return TYPE_RANK[type] ?? 50
}

function fieldCompare(
  a: ItemSortable,
  b: ItemSortable,
  field: ItemListSortPref['field'],
): number {
  switch (field) {
    case 'priority':
      return prioritySortKey(a.priority) - prioritySortKey(b.priority)
    case 'type':
      return typeSortKey(a.item_type) - typeSortKey(b.item_type)
    case 'status':
      return STATUS_RANK[a.status] - STATUS_RANK[b.status]
    case 'created':
      return (a.created_at || '').localeCompare(b.created_at || '')
    case 'modified':
      return (a.updated_at || '').localeCompare(b.updated_at || '')
    case 'manual':
      return 0 // handled by `compareItemsManual`
    case 'name':
      return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
  }
}

/**
 * Single-field sort for Topic/Project item lists (user preference).
 * Direction flips the primary key; name ASC is the stable tie-break
 * (created ASC when sorting by name).
 */
function compareItemsByField(
  a: ItemSortable,
  b: ItemSortable,
  field: ItemListSortPref['field'],
  dir: ItemListSortPref['dir'],
): number {
  const primary = fieldCompare(a, b, field)
  if (primary !== 0) return dir === 'asc' ? primary : -primary

  if (field !== 'name') {
    const byName = a.title.localeCompare(b.title, undefined, {
      sensitivity: 'base',
    })
    if (byName !== 0) return byName
  }

  return (a.created_at || '').localeCompare(b.created_at || '')
}

/** Sort a copy of `items` by one Topic/Project list field + direction. */
function sortItemsByField<T extends ItemSortable>(
  items: T[],
  field: ItemListSortPref['field'],
  dir: ItemListSortPref['dir'],
): T[] {
  return [...items].sort((a, b) => compareItemsByField(a, b, field, dir))
}

/**
 * Manual order inside each status. Items never dragged follow the dragged
 * ones, in the usual ranking.
 */
function compareItemsManual(
  a: ItemSortable,
  b: ItemSortable,
  stageA: TopicStage | null | undefined = null,
  stageB: TopicStage | null | undefined = null,
): number {
  const byStatus = STATUS_RANK[a.status] - STATUS_RANK[b.status]
  if (byStatus !== 0) return byStatus
  const orderA = a.sort_order ?? Number.MAX_SAFE_INTEGER
  const orderB = b.sort_order ?? Number.MAX_SAFE_INTEGER
  return orderA - orderB || compareItems(a, b, stageA, stageB)
}

/** `ids` with `id` moved to the place `targetId` holds. */
export function moveInOrder(ids: string[], id: string, targetId: string): string[] {
  const to = ids.indexOf(targetId)
  if (to < 0 || !ids.includes(id)) return ids
  const next = ids.filter((x) => x !== id)
  next.splice(to, 0, id)
  return next
}

/**
 * Topic/Project item lists: status uses the shared Pickup helper (`sortItems`).
 * Other fields keep the user single-field sort.
 */
export function sortListedItems<T extends ItemSortable>(
  items: T[],
  field: ItemListSortPref['field'],
  dir: ItemListSortPref['dir'],
  getStage?: (item: T) => TopicStage | null | undefined,
): T[] {
  if (field === 'manual') {
    return [...items].sort((a, b) =>
      compareItemsManual(a, b, getStage?.(a) ?? null, getStage?.(b) ?? null),
    )
  }
  if (field === 'status') {
    const sorted = sortItems(items, getStage)
    return dir === 'desc' ? sorted.reverse() : sorted
  }
  return sortItemsByField(items, field, dir)
}

export type TopicSortable = Pick<
  Topic,
  'title' | 'priority' | 'created_at' | 'updated_at' | 'stage'
>

/**
 * Topic list order matches items (minus status): priority (1→3) → stage →
 * create/update time → name.
 */
export function compareTopics(a: TopicSortable, b: TopicSortable): number {
  const byPriority = prioritySortKey(a.priority) - prioritySortKey(b.priority)
  if (byPriority !== 0) return byPriority

  const byStage = stageSortKey(a.stage) - stageSortKey(b.stage)
  if (byStage !== 0) return byStage

  const actA = itemActivityAt(a)
  const actB = itemActivityAt(b)
  if (actA !== actB) return actB.localeCompare(actA)

  return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
}

export function sortTopics<T extends TopicSortable>(topics: T[]): T[] {
  return [...topics].sort(compareTopics)
}

/**
 * Project page + sidebar: Topics with ≥1 todo first, then the shared Topic ranking.
 */
function compareTopicsInProject<
  T extends TopicSortable & { items: Array<{ status: string }> },
>(a: T, b: T): number {
  const aOpen = a.items.some((item) => item.status === 'todo')
  const bOpen = b.items.some((item) => item.status === 'todo')
  if (aOpen !== bOpen) return aOpen ? -1 : 1
  return compareTopics(a, b)
}

export function sortTopicsInProject<
  T extends TopicSortable & { items: Array<{ status: string }> },
>(topics: T[]): T[] {
  return [...topics].sort(compareTopicsInProject)
}

/**
 * SQL ORDER BY fragment for item lists (no topic join — stage applied in JS when known).
 * Status (in progress → todo → suspended → done), then inside each status:
 * Done → completion time (end_at) DESC; others → priority ASC → updated_at DESC.
 * Mirrors `compareItems` (stage is applied in JS when known).
 */
export const ITEM_LIST_ORDER_SQL = `
  CASE status WHEN 'in_progress' THEN 0 WHEN 'todo' THEN 1 WHEN 'suspended' THEN 2 WHEN 'done' THEN 3 ELSE 4 END,
  CASE WHEN status = 'done' THEN 0 ELSE priority END ASC,
  CASE
    WHEN status = 'done' THEN COALESCE(NULLIF(end_at, ''), NULLIF(updated_at, ''), created_at)
    ELSE COALESCE(NULLIF(updated_at, ''), created_at)
  END DESC,
  title COLLATE NOCASE ASC
`.trim()
