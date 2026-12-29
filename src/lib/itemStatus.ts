/** What the status of the Items decides: order, colours, what is still open. */
import type { Item, ItemStatus } from '../db/types'

/** The order of the lists. */
export const STATUS_ORDER: ItemStatus[] = ['in_progress', 'todo', 'suspended', 'done']

type WithStatus = Pick<Item, 'status'>

/** Still to finish: only these have a priority. */
export function isOpenItemStatus(status: ItemStatus): boolean {
  return status === 'todo' || status === 'in_progress'
}

/** The priority of a Topic counts until all its Items are done or suspended. */
export function topicHasPriority(items: WithStatus[]): boolean {
  return items.length === 0 || items.some((item) => isOpenItemStatus(item.status))
}

export function isTopicComplete(items: WithStatus[]): boolean {
  return items.length > 0 && items.every((item) => item.status === 'done')
}

/** A Topic has the colour of the first of these that one of its Items has. */
const topicStatus = (items: WithStatus[]) =>
  (['todo', 'in_progress', 'suspended', 'done'] as const).find((status) =>
    items.some((item) => item.status === status),
  )

export const topicStatusRowClass = (items: WithStatus[]) =>
  `topic-status-${topicStatus(items) ?? 'empty'}`

/** Without Items it is grey, as when they are all done. */
export const topicStatusIconClass = (items: WithStatus[]) =>
  `kind-icon item-icon ${topicStatus(items) ?? 'done'}`

/** The colour of an Item: done but still to release is white, until it is in production. */
export function itemVisualStatus(item: Pick<Item, 'status' | 'to_release' | 'stage'>): string {
  const pending = item.status === 'done' && item.to_release && item.stage !== 'production'
  return pending ? 'done_pending' : item.status
}
