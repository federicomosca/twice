/** Delete a project, a Topic or an Item with everything that belongs to it. */
import { deleteRow, TABLE_OF, write } from './rows'

/** The tables that say what a row belongs to with `owner_kind` and `owner_id`. */
const OWNED = ['entity_links', 'entity_documents', 'assignments', 'book_page_links']

/**
 * Most rows go together with what they belong to: `schema.ts` says so, with ON
 * DELETE CASCADE. It cannot for these, so those left without an owner go here.
 */
function deleteRowsWithoutOwner(): void {
  const without = (owner: string, owners: string) => `${owner} NOT IN (SELECT id FROM ${owners})`
  for (const table of OWNED) {
    for (const [kind, owners] of Object.entries(TABLE_OF)) {
      write(`DELETE FROM ${table} WHERE owner_kind = :kind AND ${without('owner_id', owners)}`, { kind })
    }
  }
  write(
    `DELETE FROM item_relations
     WHERE ${without('item_a_id', 'items')} OR ${without('item_b_id', 'items')}`,
  )
  write(`DELETE FROM knowledge_page_topics WHERE ${without('topic_id', 'topics')}`)
}

export function deleteProject(id: string): void {
  deleteRow('projects', id)
  deleteRowsWithoutOwner()
}

export function deleteTopic(id: string): void {
  // By themselves its Items would stay, as Quick Items.
  write(`DELETE FROM items WHERE topic_id = :id`, { id })
  deleteRow('topics', id)
  deleteRowsWithoutOwner()
}

export function deleteItem(id: string): void {
  deleteRow('items', id)
  deleteRowsWithoutOwner()
}
