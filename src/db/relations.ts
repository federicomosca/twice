/** Relations between two Items of the same project. */
import { tr } from '../lib/i18n/tr'
import { getItem } from './items'
import { allRows, deleteRow, insertRow, nowIso, oneRow, updateRow } from './rows'
import type { ItemRelation, ItemRelationMode } from './types'

/** `depends_on`: the Item `a` depends on `b`. `related` is the same in both ways. */
type Saved = {
  id: string
  item_a_id: string
  item_b_id: string
  kind: 'related' | 'depends_on'
  created_at: string
}

/** What to save for `mode`, as seen from `itemId`. */
function asSaved(
  itemId: string,
  otherId: string,
  mode: ItemRelationMode,
): Pick<Saved, 'item_a_id' | 'item_b_id' | 'kind'> {
  // In the order of the ids, `related` can be saved only once for two Items.
  const thisFirst = mode === 'related' ? itemId < otherId : mode === 'depends_on'
  return {
    item_a_id: thisFirst ? itemId : otherId,
    item_b_id: thisFirst ? otherId : itemId,
    kind: mode === 'related' ? 'related' : 'depends_on',
  }
}

export function listItemRelations(itemId: string): ItemRelation[] {
  return allRows<Saved>(
    `SELECT * FROM item_relations WHERE item_a_id = :itemId OR item_b_id = :itemId
     ORDER BY created_at`,
    { itemId },
  ).flatMap(({ id, item_a_id, item_b_id, kind }) => {
    const isFirst = item_a_id === itemId
    const other = getItem(isFirst ? item_b_id : item_a_id)
    if (!other) return []
    return [{ id, other, mode: kind === 'related' ? kind : isFirst ? 'depends_on' : 'blocks' }]
  })
}

/** Link two Items of the same project. `mode` is read from `itemId`. */
export function addItemRelation(
  itemId: string,
  otherId: string,
  mode: ItemRelationMode = 'related',
): void {
  if (itemId === otherId) throw new Error(tr('An Item cannot relate to itself'))
  if (getItem(itemId)?.project_id !== getItem(otherId)?.project_id) {
    throw new Error(tr('Items must belong to the same project'))
  }
  if (listItemRelations(itemId).some((relation) => relation.other.id === otherId)) {
    throw new Error(tr('These Items are already related'))
  }
  insertRow('item_relations', { ...asSaved(itemId, otherId, mode), created_at: nowIso() })
}

/** Change how `itemId` relates to the other Item. */
export function updateItemRelationMode(id: string, itemId: string, mode: ItemRelationMode): void {
  const saved = oneRow<Saved>(`SELECT * FROM item_relations WHERE id = :id`, { id })
  if (!saved) return
  const otherId = saved.item_a_id === itemId ? saved.item_b_id : saved.item_a_id
  updateRow('item_relations', id, asSaved(itemId, otherId, mode))
}

export function deleteItemRelation(id: string): void {
  deleteRow('item_relations', id)
}
