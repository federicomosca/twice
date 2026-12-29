/**
 * Team address book and who works on what. A Topic or Item without people of
 * its own inherits: Item → its Topic → the owner of the vault. An Item whose
 * inherited people were all removed stops inheriting.
 */
import { allRows, deleteRow, insertRow, updateRow, write } from './rows'
import type { Person } from './types'

/** The owner first, then colleagues in the order they were added. */
export function listPeople(): Person[] {
  return allRows<Person>(`SELECT * FROM people ORDER BY is_me DESC, sort_order, name`).map(
    (row) => ({ ...row, is_me: Boolean(row.is_me) }),
  )
}

export function newPerson(is_me = false): Person {
  return { id: crypto.randomUUID(), name: '', email: '', role: '', is_me }
}

/**
 * Replace the address book. People no longer listed also leave their Items.
 * A new entry without a name is dropped; a saved one keeps its old name.
 */
export function savePeople(next: Person[]): void {
  const before = new Map(listPeople().map((p) => [p.id, p]))
  const people = next
    .map((p) => ({ ...p, name: p.name.trim() || before.get(p.id)?.name || '' }))
    .filter((p) => p.name)
  people.forEach(({ id, name, email, role, is_me }, sort_order) => {
    const values = { name, email: email.trim(), role: role.trim(), is_me, sort_order }
    if (before.delete(id)) updateRow('people', id, values)
    else insertRow('people', { id, ...values })
  })
  // What is left is no longer listed.
  for (const id of before.keys()) {
    write(`DELETE FROM assignments WHERE person_id = :id`, { id })
    deleteRow('people', id)
  }
}

/** A Topic, or an Item with the Topic it is in. */
type Work = { kind: 'topic' | 'item'; id: string; topic_id?: string | null }

/** `person_id` of the row saying “do not inherit the Topic’s people”. */
const NOBODY = ''

/** All the assignments, read once: ask it who works on a Topic or an Item. */
export function readAssignees(): (work: Work) => string[] {
  const rows = Map.groupBy(
    allRows<{ owner: string; person_id: string }>(
      `SELECT owner_kind || owner_id AS owner, person_id FROM assignments`,
    ),
    (row) => row.owner,
  )
  return ({ kind, id, topic_id }) => {
    const chosen = rows.get(kind + id) ?? (topic_id ? rows.get(`topic${topic_id}`) : undefined)
    return (chosen ?? []).map((row) => row.person_id).filter((person) => person !== NOBODY)
  }
}

/** Choose who works on a Topic or an Item, in place of who did. */
export function setAssignees(work: Work, personIds: string[]): void {
  const { kind, id } = work
  write(`DELETE FROM assignments WHERE owner_kind = :kind AND owner_id = :id`, { kind, id })
  const wouldInherit = readAssignees()(work).length > 0
  for (const person of personIds.length === 0 && wouldInherit ? [NOBODY] : personIds) {
    write(
      `INSERT INTO assignments (owner_kind, owner_id, person_id) VALUES (:kind, :id, :person)`,
      { kind, id, person },
    )
  }
}
