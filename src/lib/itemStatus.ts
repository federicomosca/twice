import type { Item, ItemStatus } from '../db/types'

/**
 * Canonical item statuses (vault settings: labels only, no add/delete).
 * List order: in progress → to do → suspended → done.
 */
export const ITEM_STATUS_IDS: ItemStatus[] = [
  'in_progress',
  'todo',
  'suspended',
  'done',
]

/**
 * Mixed item lists and Tema page groups:
 * In progress → To do → Suspended → Done.
 */
export const ITEM_STATUS_LIST_ORDER: ItemStatus[] = ITEM_STATUS_IDS

/** Tema page groups use the same status order as every other item list. */
export const TEMA_STATUS_GROUP_ORDER: ItemStatus[] = ITEM_STATUS_LIST_ORDER

/** Open work (Pickup main lists, project “open” counts, Pipeline). */
export function isOpenItemStatus(status: string): boolean {
  return status === 'todo' || status === 'in_progress'
}

/** Pickup bottom section — suspended only (done stays out). */
export function isPickupSuspendedStatus(status: string): boolean {
  return status === 'suspended'
}

/** Priority applies while the item is still in flight. */
export function isActivePriorityStatus(status: string): boolean {
  return status === 'todo' || status === 'in_progress'
}

/**
 * Tema list P1 badge: hide when every child item is done/suspended.
 * Empty Temi still show P1; badge returns when any item is todo / in progress.
 */
export function isTemaListPriorityActive(
  items: Array<{ status: string }>,
): boolean {
  if (items.length === 0) return true
  return items.some((item) => isActivePriorityStatus(item.status))
}

/** Tema end stamps when every child item is Done (at least one item). */
export function isTemaComplete(items: Array<{ status: string }>): boolean {
  return items.length > 0 && items.every((item) => item.status === 'done')
}

/**
 * List row color for a Tema from its items:
 * todo → in progress → suspended → all done. Empty stays un-tinted.
 */
export function temaListStatus(
  items: Array<{ status: string }>,
): ItemStatus | null {
  if (items.some((item) => item.status === 'todo')) return 'todo'
  if (items.some((item) => item.status === 'in_progress')) return 'in_progress'
  if (items.some((item) => item.status === 'suspended')) return 'suspended'
  if (isTemaComplete(items)) return 'done'
  return null
}

/** A Tema with no items yet is shown grey, like a finished one ("to fill in"). */
export const TEMA_EMPTY_STATUS_CLASS = 'tema-status-empty'

export function temaStatusRowClass(
  items: Array<{ status: string }>,
): string {
  if (items.length === 0) return TEMA_EMPTY_STATUS_CLASS
  const status = temaListStatus(items)
  return status ? `tema-status-${status}` : ''
}

export function temaStatusIconClass(
  items: Array<{ status: string }>,
): string {
  if (items.length === 0) return 'kind-icon item-icon done'
  const status = temaListStatus(items)
  return status ? `kind-icon item-icon ${status}` : 'kind-icon'
}

/**
 * Visual status for item icons: Done + To release that has not reached
 * production yet is `done_pending` (white); in production it is plain done.
 */
export function itemVisualStatus(
  item: Pick<Item, 'status' | 'to_release' | 'stage'>,
): string {
  if (item.status === 'done' && item.to_release && item.stage !== 'produzione') {
    return 'done_pending'
  }
  return item.status
}
