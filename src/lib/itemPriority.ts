import type { ItemPriority } from '../db/types'

export const DEFAULT_ITEM_PRIORITY: ItemPriority = 2

/** DB storage is the level itself: 1 = top, 2 = default, 3 = lowest. */
export function priorityToInt(priority: ItemPriority): number {
  return priority
}

export function intToPriority(value: number | null | undefined): ItemPriority {
  const n = Number(value ?? DEFAULT_ITEM_PRIORITY)
  if (n === 1 || n === 3) return n
  return 2
}


