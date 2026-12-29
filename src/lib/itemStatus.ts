/** What the status of the Items decides: order, colours, what is still open. */
import type { Item, ItemStatus } from '../db/types'

/** The order of the lists. */
export const STATUS_ORDER: ItemStatus[] = ['in_progress', 'todo', 'suspended', 'done']

type WithStatus = Pick<Item, 'status'>
type WithRelease = Pick<Item, 'status' | 'to_release' | 'stage'>

/** Still to finish: only these have a priority. */
export function isOpenItemStatus(status: ItemStatus): boolean {
  return status === 'todo' || status === 'in_progress'
}

/** The priority of a Topic counts until all its Items are done or suspended. */
export function topicHasPriority(items: WithStatus[]): boolean {
  return items.length === 0 || items.some((item) => isOpenItemStatus(item.status))
}

/** What an Item looks like: done but still to release is white, until it is in production. */
export function itemVisualStatus(item: WithRelease): ItemStatus | 'done_pending' {
  const pending = item.status === 'done' && item.to_release && item.stage !== 'production'
  return pending ? 'done_pending' : item.status
}

/** The Items that keep a Topic open: not done, or still to release. At zero it is closed. */
export function topicItemsToGo(items: WithRelease[]): number {
  return items.filter((item) => itemVisualStatus(item) !== 'done').length
}

/** A Topic looks like the first of these that one of its Items has. */
export function topicStatus(items: WithRelease[]) {
  const found = new Set(items.map(itemVisualStatus))
  return (['todo', 'in_progress', 'suspended', 'done_pending', 'done'] as const).find((status) =>
    found.has(status),
  )
}

export const topicStatusRowClass = (items: WithRelease[]) =>
  `topic-status-${topicStatus(items) ?? 'empty'}`

/** Without Items it is grey, as when it is closed. */
export const topicStatusIconClass = (items: WithRelease[]) =>
  `kind-icon item-icon ${topicStatus(items) ?? 'done'}`
