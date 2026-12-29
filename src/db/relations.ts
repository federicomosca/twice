/** Relations between two Items of the same project. */
import type { SqlValue } from 'sql.js'
import { v4 as uuid } from 'uuid'
import { tr } from '../lib/i18n/tr'
import { getDatabase, persistDatabase } from './client'
import { getItem } from './items'
import { allRows, nowIso, oneRow } from './rows'
import type { ItemRelation, ItemRelationMode } from './types'

/** Drop every relation that involves one of these items. */
export function deleteRelationsForItems(itemIds: string[]): void {
  if (itemIds.length === 0) return
  const db = getDatabase()
  for (const id of itemIds) {
    db.run(
      `DELETE FROM item_relations WHERE item_a_id = :id OR item_b_id = :id`,
      { ':id': id },
    )
  }
}

function modeFromRow(
  row: Record<string, SqlValue>,
  itemId: string,
): ItemRelationMode {
  if (String(row.kind) === 'related') return 'related'
  return String(row.item_a_id) === itemId ? 'depends_on' : 'blocks'
}

/** Relations of an item, with the other item resolved (same project only). */
export function listItemRelations(itemId: string): ItemRelation[] {
  const rows = allRows(
    `SELECT * FROM item_relations
     WHERE item_a_id = :id OR item_b_id = :id
     ORDER BY created_at ASC`,
    { ':id': itemId },
  )
  const out: ItemRelation[] = []
  for (const row of rows) {
    const otherId =
      String(row.item_a_id) === itemId
        ? String(row.item_b_id)
        : String(row.item_a_id)
    const other = getItem(otherId)
    if (!other) continue
    out.push({
      id: String(row.id),
      mode: modeFromRow(row, itemId),
      other,
      created_at: String(row.created_at),
    })
  }
  return out
}

function relationPairExists(aId: string, bId: string): boolean {
  return (
    oneRow(
      `SELECT 1 AS x FROM item_relations
       WHERE (item_a_id = :a AND item_b_id = :b)
          OR (item_a_id = :b AND item_b_id = :a)`,
      { ':a': aId, ':b': bId },
    ) != null
  )
}

/** Columns to store for `mode` seen from `itemId` toward `otherId`. */
function relationColumns(
  itemId: string,
  otherId: string,
  mode: ItemRelationMode,
): { a: string; b: string; kind: 'related' | 'depends_on' } {
  if (mode === 'related') {
    const [a, b] = itemId < otherId ? [itemId, otherId] : [otherId, itemId]
    return { a, b, kind: 'related' }
  }
  if (mode === 'depends_on') return { a: itemId, b: otherId, kind: 'depends_on' }
  return { a: otherId, b: itemId, kind: 'depends_on' }
}

/**
 * Link two items of the same project. `mode` is read from `itemId`:
 * related, depends_on (this depends on other) or blocks (other depends on this).
 */
export function addItemRelation(
  itemId: string,
  otherId: string,
  mode: ItemRelationMode = 'related',
): ItemRelation {
  if (itemId === otherId) throw new Error(tr('An Item cannot relate to itself'))
  const item = getItem(itemId)
  const other = getItem(otherId)
  if (!item || !other) throw new Error(tr('Item not found'))
  if (item.project_id !== other.project_id) {
    throw new Error(tr('Items must belong to the same project'))
  }
  if (relationPairExists(itemId, otherId)) {
    throw new Error(tr('These Items are already related'))
  }
  const { a, b, kind } = relationColumns(itemId, otherId, mode)
  const id = uuid()
  const created_at = nowIso()
  getDatabase().run(
    `INSERT INTO item_relations (id, item_a_id, item_b_id, kind, created_at)
     VALUES (:id, :a, :b, :kind, :created_at)`,
    { ':id': id, ':a': a, ':b': b, ':kind': kind, ':created_at': created_at },
  )
  persistDatabase()
  return { id, mode, other, created_at }
}

/** Change how `itemId` relates to the other side of an existing relation. */
export function updateItemRelationMode(
  relationId: string,
  itemId: string,
  mode: ItemRelationMode,
): void {
  const row = oneRow(`SELECT * FROM item_relations WHERE id = :id`, {
    ':id': relationId,
  })
  if (!row) throw new Error(tr('Relation not found'))
  const otherId =
    String(row.item_a_id) === itemId
      ? String(row.item_b_id)
      : String(row.item_a_id)
  const { a, b, kind } = relationColumns(itemId, otherId, mode)
  getDatabase().run(
    `UPDATE item_relations SET item_a_id = :a, item_b_id = :b, kind = :kind
     WHERE id = :id`,
    { ':id': relationId, ':a': a, ':b': b, ':kind': kind },
  )
  persistDatabase()
}

export function deleteItemRelation(relationId: string): void {
  getDatabase().run(`DELETE FROM item_relations WHERE id = :id`, {
    ':id': relationId,
  })
  persistDatabase()
}
