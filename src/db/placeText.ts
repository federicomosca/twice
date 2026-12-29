/** A text written on an Item, on a Topic or in a note, put in Books or in the Knowledge of a project. */
import { entityAddress } from '../lib/entityAddress'
import { createBook, createBookPage, linkBookPage } from './books'
import { createKnowledgePage, getKnowledgePage, linkTopic, updateKnowledgePage } from './knowledge'
import type { BookPage, NavSelection } from './types'

export type Destination =
  /** A page of its own, in a book or in one of its chapters. */
  | ({ kind: 'book' } & Pick<BookPage, 'book_id' | 'chapter_id'>)
  | { kind: 'new-book'; title: string }
  /** At the end of an area of the Knowledge. */
  | { kind: 'area'; pageId: string }
  | { kind: 'new-area'; projectId: string; title: string }

export type Source = { kind: 'item' | 'topic'; id: string }

/** With the Item or the Topic it comes from, there is a link to go back to it. */
type Text = Pick<BookPage, 'title' | 'body'> & { source?: Source }
type Place = Extract<NavSelection, { kind: 'book-page' | 'knowledge' }>

/** A note named with the day it was written has no name worth keeping in an area. */
const namedByDay = (title: string) => /^\d{4}-\d{2}-\d{2}/.test(title)

/** Put the text there, and return the page where it is now. */
export function placeText({ title, body, source }: Text, to: Destination): Place {
  if (to.kind === 'book' || to.kind === 'new-book') {
    const { book_id, chapter_id } =
      to.kind === 'book' ? to : { book_id: createBook(to.title).id, chapter_id: null }
    const source_item_id = source?.kind === 'item' ? source.id : null
    const { id } = createBookPage({ title, body, source_item_id, book_id, chapter_id })
    if (source?.kind === 'topic') linkBookPage(id, { kind: 'topic', id: source.id })
    return { kind: 'book-page', id }
  }
  const link = source && entityAddress(source.kind, source.id, title)
  if (to.kind === 'new-area') {
    // A Topic is linked in the field of the area.
    const text = link && source.kind === 'item' ? `${link}\n\n${body}`.trimEnd() : body
    const { id } = createKnowledgePage(to.projectId, to.title, text)
    if (source?.kind === 'topic') linkTopic(id, source.id)
    return { kind: 'knowledge', id: to.projectId, pageId: id }
  }
  const area = getKnowledgePage(to.pageId)!
  const heading = link || (namedByDay(title) ? '' : title)
  const piece = heading ? `## ${heading}\n\n${body}` : body
  updateKnowledgePage(area.id, { body: `${area.body.trimEnd()}\n\n${piece}`.trim() })
  if (source?.kind === 'topic') linkTopic(area.id, source.id)
  return { kind: 'knowledge', id: area.project_id, pageId: area.id }
}
