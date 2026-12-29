/** Books: their chapters, their pages in order, and what each page is about. */
import type { SqlValue } from 'sql.js'
import { v4 as uuid } from 'uuid'
import { tr } from '../lib/i18n/tr'
import { getDatabase, persistDatabase } from './client'
import { allRows, nowIso, oneRow } from './rows'
import {
  ACCOUNT_COLORS,
  type Book,
  type BookChapter,
  type BookPage,
  type Item,
  type Note,
} from './types'

/* ---------- Books ---------- */

function mapBook(r: Record<string, SqlValue>): Book {
  return {
    id: String(r.id),
    title: String(r.title),
    description: String(r.description),
    color: String(r.color || ACCOUNT_COLORS[7]),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  }
}

export function listBooks(): Book[] {
  return allRows(`SELECT * FROM books ORDER BY title COLLATE NOCASE`).map(mapBook)
}

export function getBook(id: string): Book | null {
  const row = oneRow(`SELECT * FROM books WHERE id = :id`, { ':id': id })
  return row ? mapBook(row) : null
}

export function createBook(title: string): Book {
  const id = uuid()
  getDatabase().run(
    `INSERT INTO books (id, title, created_at, updated_at) VALUES (:id, :title, :now, :now)`,
    { ':id': id, ':title': title.trim() || 'Untitled book', ':now': nowIso() },
  )
  persistDatabase()
  return getBook(id)!
}

export function updateBook(
  id: string,
  patch: Partial<Pick<Book, 'title' | 'description' | 'color'>>,
): void {
  const current = getBook(id)
  if (!current) throw new Error(tr('Book not found'))
  const next = { ...current, ...patch }
  getDatabase().run(
    `UPDATE books SET title = :title, description = :description, color = :color,
       updated_at = :now WHERE id = :id`,
    {
      ':id': id,
      ':title': next.title,
      ':description': next.description,
      ':color': next.color,
      ':now': nowIso(),
    },
  )
  persistDatabase()
}

/** Delete a book and its chapters; its pages are kept and become loose. */
export function deleteBook(id: string): void {
  const db = getDatabase()
  db.run(`UPDATE book_pages SET book_id = NULL, chapter_id = NULL WHERE book_id = :id`, { ':id': id })
  db.run(`DELETE FROM books WHERE id = :id`, { ':id': id })
  persistDatabase()
}

/* ---------- Chapters ---------- */

export function listChapters(bookId: string): BookChapter[] {
  return allRows(
    `SELECT * FROM book_chapters WHERE book_id = :book ORDER BY sort_order, rowid`,
    { ':book': bookId },
  ).map((r) => ({ id: String(r.id), book_id: String(r.book_id), title: String(r.title) }))
}

export function createChapter(bookId: string, title: string): string {
  const id = uuid()
  getDatabase().run(
    `INSERT INTO book_chapters (id, book_id, title, sort_order) VALUES (:id, :book, :title,
       (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM book_chapters WHERE book_id = :book))`,
    { ':id': id, ':book': bookId, ':title': title },
  )
  persistDatabase()
  return id
}

export function renameChapter(id: string, title: string): void {
  getDatabase().run(`UPDATE book_chapters SET title = :title WHERE id = :id`, {
    ':id': id,
    ':title': title,
  })
  persistDatabase()
}

/** One place up or down in its book. */
export function moveChapter(chapter: BookChapter, direction: 'up' | 'down'): void {
  const ids = listChapters(chapter.book_id).map((c) => c.id)
  const from = ids.indexOf(chapter.id)
  const to = from + (direction === 'up' ? -1 : 1)
  if (from < 0 || to < 0 || to >= ids.length) return
  ids.splice(to, 0, ...ids.splice(from, 1))
  saveOrder('book_chapters', ids)
  persistDatabase()
}

/** Delete a chapter; its pages stay in the book, after those without a chapter. */
export function deleteChapter(chapter: BookChapter): void {
  const place = { book_id: chapter.book_id, chapter_id: null }
  const pages = [...pagesAt(place), ...pagesAt({ ...place, chapter_id: chapter.id })]
  // Its pages lose their chapter by themselves (ON DELETE SET NULL).
  getDatabase().run(`DELETE FROM book_chapters WHERE id = :id`, { ':id': chapter.id })
  saveOrder('book_pages', pages.map((p) => p.id))
  persistDatabase()
}

function saveOrder(table: 'book_chapters' | 'book_pages', ids: string[]): void {
  ids.forEach((id, order) =>
    getDatabase().run(`UPDATE ${table} SET sort_order = :order WHERE id = :id`, {
      ':id': id,
      ':order': order,
    }),
  )
}

/* ---------- Pages ---------- */

export const UNTITLED_PAGE = 'Untitled page'

/** Where a page is: loose, in a book, or in one of its chapters. */
export type PagePlace = Pick<BookPage, 'book_id' | 'chapter_id'>

function mapBookPage(r: Record<string, SqlValue>): BookPage {
  return {
    id: String(r.id),
    title: String(r.title),
    body: String(r.body ?? ''),
    source_item_id: r.source_item_id == null ? null : String(r.source_item_id),
    book_id: r.book_id == null ? null : String(r.book_id),
    chapter_id: r.chapter_id == null ? null : String(r.chapter_id),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  }
}

/** Every page, the last changed first. */
export function listBookPages(): BookPage[] {
  return allRows(`SELECT * FROM book_pages ORDER BY updated_at DESC`).map(mapBookPage)
}

export function getBookPage(id: string): BookPage | null {
  const row = oneRow(`SELECT * FROM book_pages WHERE id = :id`, { ':id': id })
  return row ? mapBookPage(row) : null
}

/** The pages in one place, in their order. */
function pagesAt(place: PagePlace): BookPage[] {
  return allRows(
    `SELECT * FROM book_pages WHERE book_id IS :book AND chapter_id IS :chapter
     ORDER BY sort_order, created_at, rowid`,
    { ':book': place.book_id, ':chapter': place.chapter_id },
  ).map(mapBookPage)
}

export type BookSection = {
  chapter: BookChapter | null
  pages: BookPage[]
  /** Number in the book of its first page. */
  first: number
}

/** A book from the first page to the last: those without a chapter, then each chapter. */
export function listBookSections(bookId: string): BookSection[] {
  let next = 1
  return [null, ...listChapters(bookId)].map((chapter) => {
    const pages = pagesAt({ book_id: bookId, chapter_id: chapter?.id ?? null })
    const first = next
    next += pages.length
    return { chapter, pages, first }
  })
}

export function createBookPage(input: {
  title: string
  body?: string
  source_item_id?: string | null
  book_id?: string | null
  chapter_id?: string | null
}): BookPage {
  const id = uuid()
  getDatabase().run(
    `INSERT INTO book_pages
       (id, title, body, source_item_id, book_id, chapter_id, sort_order, created_at, updated_at)
     VALUES (:id, :title, :body, :source_item_id, :book, :chapter,
       (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM book_pages
        WHERE book_id IS :book AND chapter_id IS :chapter),
       :now, :now)`,
    {
      ':id': id,
      ':title': input.title.trim() || UNTITLED_PAGE,
      ':body': input.body ?? '',
      ':source_item_id': input.source_item_id ?? null,
      ':book': input.book_id ?? null,
      ':chapter': input.chapter_id ?? null,
      ':now': nowIso(),
    },
  )
  persistDatabase()
  return getBookPage(id)!
}

export function updateBookPage(id: string, patch: Partial<Pick<BookPage, 'title' | 'body'>>): void {
  const current = getBookPage(id)
  if (!current) throw new Error(tr('Page not found'))
  const next = { ...current, ...patch }
  getDatabase().run(
    `UPDATE book_pages SET title = :title, body = :body, updated_at = :now WHERE id = :id`,
    { ':id': id, ':title': next.title, ':body': next.body, ':now': nowIso() },
  )
  persistDatabase()
}

/** Put a page in a place, at a position among the others there; without one, last. */
export function placeBookPage(id: string, place: PagePlace, position = Infinity): void {
  const ids = pagesAt(place)
    .map((p) => p.id)
    .filter((other) => other !== id)
  ids.splice(position, 0, id)
  getDatabase().run(`UPDATE book_pages SET book_id = :book, chapter_id = :chapter WHERE id = :id`, {
    ':id': id,
    ':book': place.book_id,
    ':chapter': place.chapter_id,
  })
  saveOrder('book_pages', ids)
  persistDatabase()
}

/** Delete a page (its source Item is left untouched). */
export function deleteBookPage(id: string): void {
  if (!getBookPage(id)) throw new Error(tr('Page not found'))
  getDatabase().run(`DELETE FROM book_pages WHERE id = :id`, { ':id': id })
  persistDatabase()
}

/** Copy an Item into Books as an editable page. The Item stays where it is. */
export function copyItemToBooks(item: Item): BookPage {
  return createBookPage({ title: item.title, body: item.body, source_item_id: item.id })
}

/** Copy a note into Books as an editable page. The note stays where it is. */
export function copyNoteToBooks(note: Note): BookPage {
  return createBookPage({ title: note.title, body: note.body })
}

/* ---------- Links to projects and Topics ---------- */

export type BookPageLink = { kind: 'project' | 'topic'; id: string }

/** What a page is about, in the order it was linked. */
export function listBookPageLinks(pageId: string): (BookPageLink & { title: string })[] {
  return allRows(
    `SELECT l.owner_kind, l.owner_id, COALESCE(p.name, t.title) AS title
     FROM book_page_links l
     LEFT JOIN projects p ON l.owner_kind = 'project' AND p.id = l.owner_id
     LEFT JOIN topics t ON l.owner_kind = 'topic' AND t.id = l.owner_id
     WHERE l.page_id = :id ORDER BY l.rowid`,
    { ':id': pageId },
  ).map((r) => ({
    kind: r.owner_kind as BookPageLink['kind'],
    id: String(r.owner_id),
    title: String(r.title),
  }))
}

export function linkBookPage(pageId: string, { kind, id }: BookPageLink): void {
  getDatabase().run(
    `INSERT OR IGNORE INTO book_page_links (page_id, owner_kind, owner_id) VALUES (:page, :kind, :id)`,
    { ':page': pageId, ':kind': kind, ':id': id },
  )
  persistDatabase()
}

export function unlinkBookPage(pageId: string, { kind, id }: BookPageLink): void {
  getDatabase().run(
    `DELETE FROM book_page_links WHERE page_id = :page AND owner_kind = :kind AND owner_id = :id`,
    { ':page': pageId, ':kind': kind, ':id': id },
  )
  persistDatabase()
}

/** The pages about a project or a Topic. */
export function bookPagesAbout({ kind, id }: BookPageLink): BookPage[] {
  return allRows(
    `SELECT * FROM book_pages
     WHERE id IN (SELECT page_id FROM book_page_links WHERE owner_kind = :kind AND owner_id = :id)
     ORDER BY title COLLATE NOCASE`,
    { ':kind': kind, ':id': id },
  ).map(mapBookPage)
}

/** Projects and Topics are not a foreign key of these links: delete them too. */
export function deleteBookPageLinks(kind: BookPageLink['kind'], ids: string[]): void {
  for (const id of ids) {
    getDatabase().run(`DELETE FROM book_page_links WHERE owner_kind = :kind AND owner_id = :id`, {
      ':kind': kind,
      ':id': id,
    })
  }
}
