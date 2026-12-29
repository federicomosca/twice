/** “Move to…”: a note becomes a page of Books, or a piece of the Knowledge of a project. */
import { listDocuments, moveDocument } from './documents'
import { deleteNote } from './notes'
import { placeText, type Destination } from './placeText'
import { write } from './rows'
import type { NavSelection, Note } from './types'

/** The texts where a link to a note can be. */
const TEXTS = {
  accounts: 'notes',
  projects: 'summary',
  topics: 'notes',
  items: 'body',
  notes: 'body',
  book_pages: 'body',
  knowledge_pages: 'body',
  progress_reports: 'body',
}

/** The links to the note lead to the page it became. */
function redirectLinks(noteId: string, pageId: string): void {
  const values = { from: `](twice://note/${noteId})`, to: `](twice://book-page/${pageId})` }
  for (const [table, text] of Object.entries(TEXTS)) {
    write(`UPDATE ${table} SET ${text} = replace(${text}, :from, :to) WHERE instr(${text}, :from)`, values)
  }
}

/**
 * Move a note with its documents, and return the page where it is now. The note
 * goes last: were something to fail before, it would still be there.
 */
export function moveNote(note: Note, to: Destination): NavSelection {
  const page = placeText(note, to)
  // An area holds no documents: they go to its project.
  const owner = page.kind === 'book-page' ? page : ({ kind: 'project', id: page.id } as const)
  for (const { id } of listDocuments({ kind: 'note', id: note.id })) moveDocument('note', id, owner)
  if (page.kind === 'book-page') redirectLinks(note.id, page.id)
  deleteNote(note.id)
  return page
}
