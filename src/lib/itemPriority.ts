import type { ItemPriority } from '../db/types'

/** UI order: escalate 3 → 2 → 1 (1 = top). */
export const ITEM_PRIORITIES: { value: ItemPriority; label: string }[] = [
  { value: 3, label: '3' },
  { value: 2, label: '2' },
  { value: 1, label: '1' },
]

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


