/**
 * Team address book and who works on what. A Tema or Item without people of
 * its own inherits: item → its Tema → the owner of the vault. An Item whose
 * inherited people were all removed stops inheriting.
 */
import type { SqlValue } from 'sql.js'
import { v4 as uuid } from 'uuid'
import { getDatabase, persistDatabase } from './client'
import type { AssignmentOwnerKind, Item, Person } from './types'

function rows(
  sql: string,
  params: Record<string, SqlValue> = {},
): Record<string, SqlValue>[] {
  const stmt = getDatabase().prepare(sql)
  stmt.bind(params)
  const out: Record<string, SqlValue>[] = []
  while (stmt.step()) out.push(stmt.getAsObject())
  stmt.free()
  return out
}

/** The owner first, then colleagues in the order they were added. */
export function listPeople(): Person[] {
  return rows(
    `SELECT * FROM people ORDER BY is_me DESC, sort_order, name`,
  ).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    email: String(r.email ?? ''),
    role: String(r.role ?? ''),
    is_me: Number(r.is_me) === 1,
  }))
}

export function newPerson(is_me = false): Person {
  return { id: uuid(), name: '', email: '', role: '', is_me }
}

/**
 * Replace the address book. People no longer listed also leave their items.
 * A new entry without a name is dropped; a saved one keeps its old name.
 */
export function savePeople(next: Person[]): void {
  const db = getDatabase()
  const before = new Map(listPeople().map((p) => [p.id, p]))
  const people = next
    .map((p) => ({ ...p, name: p.name.trim() || before.get(p.id)?.name || '' }))
    .filter((p) => p.name)
  const kept = new Set(people.map((p) => p.id))
  for (const id of before.keys()) {
    if (kept.has(id)) continue
    db.run(`DELETE FROM assignments WHERE person_id = :id`, { ':id': id })
    db.run(`DELETE FROM people WHERE id = :id`, { ':id': id })
  }
  people.forEach((p, i) => {
    db.run(
      `INSERT INTO people (id, name, email, role, is_me, sort_order)
       VALUES (:id, :name, :email, :role, :is_me, :sort)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name, email = excluded.email, role = excluded.role,
         is_me = excluded.is_me, sort_order = excluded.sort_order`,
      {
        ':id': p.id,
        ':name': p.name,
        ':email': p.email.trim(),
        ':role': p.role.trim(),
        ':is_me': p.is_me ? 1 : 0,
        ':sort': i,
      },
    )
  })
  persistDatabase()
}

/** `person_id` of the row saying “do not inherit the Tema’s people”. */
const NOBODY = ''

function assignmentRows(kind: AssignmentOwnerKind, ownerId: string): string[] {
  return rows(
    `SELECT person_id FROM assignments
     WHERE owner_kind = :kind AND owner_id = :id`,
    { ':kind': kind, ':id': ownerId },
  ).map((r) => String(r.person_id))
}

/** People set on this Tema / Item itself, without what it inherits. */
export function listAssigneeIds(
  kind: AssignmentOwnerKind,
  ownerId: string,
): string[] {
  return assignmentRows(kind, ownerId).filter((id) => id !== NOBODY)
}

/** Whether an Item still takes its Tema’s people. */
export function inheritsPeople(itemId: string): boolean {
  return assignmentRows('item', itemId).length === 0
}

export function setAssignee(
  kind: AssignmentOwnerKind,
  ownerId: string,
  personId: string,
  on: boolean,
): void {
  // Read before the change: an Item left empty must not fall back to these.
  const inheritable =
    kind === 'item' &&
    rows(
      `SELECT 1 FROM items i JOIN assignments a
         ON a.owner_kind = 'tema' AND a.owner_id = i.tema_id
       WHERE i.id = :id LIMIT 1`,
      { ':id': ownerId },
    ).length > 0
  getDatabase().run(
    on
      ? `INSERT OR IGNORE INTO assignments (owner_kind, owner_id, person_id)
         VALUES (:kind, :id, :person)`
      : `DELETE FROM assignments
         WHERE owner_kind = :kind AND owner_id = :id AND person_id = :person`,
    { ':kind': kind, ':id': ownerId, ':person': personId },
  )
  if (on) {
    getDatabase().run(
      `DELETE FROM assignments
       WHERE owner_kind = :kind AND owner_id = :id AND person_id = :nobody`,
      { ':kind': kind, ':id': ownerId, ':nobody': NOBODY },
    )
  } else if (inheritable && assignmentRows(kind, ownerId).length === 0) {
    getDatabase().run(
      `INSERT INTO assignments (owner_kind, owner_id, person_id)
       VALUES (:kind, :id, :nobody)`,
      { ':kind': kind, ':id': ownerId, ':nobody': NOBODY },
    )
  }
  persistDatabase()
}

/** Who works on an item, after inheritance. Empty only without an owner name. */
export function peopleOnItem(
  item: Pick<Item, 'id' | 'tema_id'>,
  people = listPeople(),
): Person[] {
  let ids = listAssigneeIds('item', item.id)
  if (inheritsPeople(item.id) && item.tema_id) {
    ids = listAssigneeIds('tema', item.tema_id)
  }
  return ids.length > 0
    ? people.filter((p) => ids.includes(p.id))
    : people.filter((p) => p.is_me)
}

/** Part of deleting the owners; the caller persists. */
export function deleteAssignments(
  kind: AssignmentOwnerKind,
  ownerIds: string[],
): void {
  for (const id of ownerIds) {
    getDatabase().run(
      `DELETE FROM assignments WHERE owner_kind = :kind AND owner_id = :id`,
      { ':kind': kind, ':id': id },
    )
  }
}
