/** Persisted item-list sort on Tema + Project pages (local app prefs). */

export type ItemListSortField =
  | 'priority'
  | 'type'
  | 'status'
  | 'created'
  | 'modified'
  | 'name'
  | 'manual'

export type ItemListSortDir = 'asc' | 'desc'

export type ItemListSortPref = {
  field: ItemListSortField
  dir: ItemListSortDir
}

const KEY = 'twice.itemListSort.v2'

export const ITEM_LIST_SORT_FIELDS: {
  value: ItemListSortField
  label: string
}[] = [
  { value: 'priority', label: 'Priority' },
  { value: 'type', label: 'Type' },
  { value: 'status', label: 'Status' },
  { value: 'created', label: 'Created' },
  { value: 'modified', label: 'Modified' },
  { value: 'name', label: 'Name' },
  { value: 'manual', label: 'Manual' },
]

/** Match Pickup: status (in progress → todo → suspended → done) first. */
export function defaultItemListSortPref(): ItemListSortPref {
  return { field: 'status', dir: 'asc' }
}

function isField(v: unknown): v is ItemListSortField {
  return (
    v === 'priority' ||
    v === 'type' ||
    v === 'status' ||
    v === 'created' ||
    v === 'modified' ||
    v === 'name' ||
    v === 'manual'
  )
}

function isDir(v: unknown): v is ItemListSortDir {
  return v === 'asc' || v === 'desc'
}

export function loadItemListSortPref(): ItemListSortPref {
  const fallback = defaultItemListSortPref()
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<ItemListSortPref>
    return {
      field: isField(parsed.field) ? parsed.field : fallback.field,
      dir: isDir(parsed.dir) ? parsed.dir : fallback.dir,
    }
  } catch {
    return fallback
  }
}

export function saveItemListSortPref(pref: ItemListSortPref): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(pref))
  } catch {
    /* ignore */
  }
}
