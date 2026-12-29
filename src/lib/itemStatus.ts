import type { Item, ItemStatus } from '../db/types'

/**
 * Canonical item statuses (vault settings: labels only, no add/delete).
 * List order: in progress → to do → suspended → done.
 */
const ITEM_STATUS_IDS: ItemStatus[] = [
  'in_progress',
  'todo',
  'suspended',
  'done',
]

/**
 * Mixed item lists and Topic page groups:
 * In progress → To do → Suspended → Done.
 */
export const ITEM_STATUS_LIST_ORDER: ItemStatus[] = ITEM_STATUS_IDS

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
 * Topic list P1 badge: hide when every child item is done/suspended.
 * Empty Topics still show P1; badge returns when any item is todo / in progress.
 */
export function isTopicListPriorityActive(
  items: Array<{ status: string }>,
): boolean {
  if (items.length === 0) return true
  return items.some((item) => isActivePriorityStatus(item.status))
}

/** Topic end stamps when every child item is Done (at least one item). */
export function isTopicComplete(items: Array<{ status: string }>): boolean {
  return items.length > 0 && items.every((item) => item.status === 'done')
}

/**
 * List row color for a Topic from its items:
 * todo → in progress → suspended → all done. Empty stays un-tinted.
 */
export function topicListStatus(
  items: Array<{ status: string }>,
): ItemStatus | null {
  if (items.some((item) => item.status === 'todo')) return 'todo'
  if (items.some((item) => item.status === 'in_progress')) return 'in_progress'
  if (items.some((item) => item.status === 'suspended')) return 'suspended'
  if (isTopicComplete(items)) return 'done'
  return null
}

/** A Topic with no items yet is shown grey, like a finished one ("to fill in"). */
const TOPIC_EMPTY_STATUS_CLASS = 'topic-status-empty'

export function topicStatusRowClass(
  items: Array<{ status: string }>,
): string {
  if (items.length === 0) return TOPIC_EMPTY_STATUS_CLASS
  const status = topicListStatus(items)
  return status ? `topic-status-${status}` : ''
}

export function topicStatusIconClass(
  items: Array<{ status: string }>,
): string {
  if (items.length === 0) return 'kind-icon item-icon done'
  const status = topicListStatus(items)
  return status ? `kind-icon item-icon ${status}` : 'kind-icon'
}

/**
 * Visual status for item icons: Done + To release that has not reached
 * production yet is `done_pending` (white); in production it is plain done.
 */
export function itemVisualStatus(
  item: Pick<Item, 'status' | 'to_release' | 'stage'>,
): string {
  if (item.status === 'done' && item.to_release && item.stage !== 'production') {
    return 'done_pending'
  }
  return item.status
}
