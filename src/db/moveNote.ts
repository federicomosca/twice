/** “Move to…”: a note becomes a page of Books, or a piece of the Knowledge of a project. */
import { createBookPage } from './books'
import { listDocuments, moveDocument } from './documents'
import { createKnowledgePage, getKnowledgePage, updateKnowledgePage } from './knowledge'
import { deleteNote } from './notes'
import { write } from './rows'
import type { BookPage, NavSelection, Note } from './types'

export type NoteDestination =
  /** A page of its own: loose, in a book or in one of its chapters. */
  | ({ kind: 'book' } & Pick<BookPage, 'book_id' | 'chapter_id'>)
  /** At the end of an area of the Knowledge. */
  | { kind: 'area'; pageId: string }
  | { kind: 'new-area'; projectId: string; title: string }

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

/** A note named with the day it was written has no name worth keeping in an area. */
const namedByDay = (title: string) => /^\d{4}-\d{2}-\d{2}/.test(title)

/**
 * Move a note with its documents, and return the page where it is now. The note
 * goes last: were something to fail before, it would still be there.
 */
export function moveNote(note: Note, to: NoteDestination): NavSelection {
  const moveDocuments = (target: Parameters<typeof moveDocument>[2]) => {
    for (const { id } of listDocuments({ kind: 'note', id: note.id })) moveDocument('note', id, target)
  }

  if (to.kind === 'book') {
    const { id } = createBookPage({ ...to, title: note.title, body: note.body })
    moveDocuments({ kind: 'book-page', id })
    redirectLinks(note.id, id)
    deleteNote(note.id)
    return { kind: 'book-page', id }
  }

  const area =
    to.kind === 'area'
      ? getKnowledgePage(to.pageId)!
      : createKnowledgePage(to.projectId, to.title, note.body)
  if (to.kind === 'area') {
    const piece = namedByDay(note.title) ? note.body : `## ${note.title}\n\n${note.body}`
    updateKnowledgePage(area.id, { body: `${area.body.trimEnd()}\n\n${piece}`.trim() })
  }
  // An area holds no documents: they go to its project.
  moveDocuments({ kind: 'project', id: area.project_id })
  deleteNote(note.id)
  return { kind: 'knowledge', id: area.project_id, pageId: area.id }
}
