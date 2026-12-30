/** Books: their chapters, their pages in order, and what each page is about. */
import { tr } from '../lib/i18n/tr'
import { moveByOne } from '../lib/sort'
import {
  allRows,
  deleteRow,
  insertRow,
  nextPlace,
  nowIso,
  oneRow,
  saveOrder,
  updateRow,
  write,
} from './rows'
import {
  ACCOUNT_COLORS,
  type Book,
  type BookChapter,
  type BookPage,
} from './types'

/* ---------- Books ---------- */

const mapBook = (row: Book): Book => ({ ...row, color: row.color || BOOK_COLOR })

export function listBooks(): Book[] {
  return allRows<Book>(`SELECT * FROM books ORDER BY title COLLATE NOCASE`).map(mapBook)
}

export function getBook(id: string): Book | null {
  const row = oneRow<Book>(`SELECT * FROM books WHERE id = :id`, { id })
  return row && mapBook(row)
}

/** Slate, unless another colour is chosen. */
export const BOOK_COLOR: string = ACCOUNT_COLORS[7]

export function createBook(title: string, color: string = BOOK_COLOR): Book {
  const now = nowIso()
  const id = insertRow('books', {
    title: title.trim(),
    color,
    created_at: now,
    updated_at: now,
  })
  return getBook(id)!
}

export function updateBook(
  id: string,
  patch: Partial<Pick<Book, 'title' | 'description' | 'color'>>,
): void {
  updateRow('books', id, { ...patch, updated_at: nowIso() })
}

/**
 * Delete a book and its chapters. Its pages go after those of the book
 * `movePagesTo`, in the order they had; with null they are deleted too.
 */
export function deleteBook(id: string, movePagesTo: string | null): void {
  for (const page of listBookSections(id).flatMap(({ pages }) => pages)) {
    if (movePagesTo) placeBookPage(page.id, { book_id: movePagesTo, chapter_id: null })
    else deleteBookPage(page.id)
  }
  deleteRow('books', id)
}

/* ---------- Chapters ---------- */

export function listChapters(bookId: string): BookChapter[] {
  return allRows(`SELECT * FROM book_chapters WHERE book_id = :bookId ORDER BY sort_order, rowid`, {
    bookId,
  })
}

export function createChapter(book_id: string, title: string): string {
  const sort_order = nextPlace('book_chapters WHERE book_id = :book_id', { book_id })
  return insertRow('book_chapters', { book_id, title, sort_order })
}

export function renameChapter(id: string, title: string): void {
  updateRow('book_chapters', id, { title })
}

/** One place up or down in its book. */
export function moveChapter(chapter: BookChapter, direction: 'up' | 'down'): void {
  const ids = listChapters(chapter.book_id).map((c) => c.id)
  saveOrder('book_chapters', moveByOne(ids, chapter.id, direction))
}

/** Delete a chapter; its pages stay in the book, after those without a chapter. */
export function deleteChapter({ id, book_id }: BookChapter): void {
  const pages = [...pagesAt({ book_id, chapter_id: null }), ...pagesAt({ book_id, chapter_id: id })]
  // Its pages lose their chapter by themselves (ON DELETE SET NULL).
  deleteRow('book_chapters', id)
  saveOrder('book_pages', pages.map((p) => p.id))
}

/* ---------- Pages ---------- */

/** The title of a page until the user gives it one; up to 3.3.0 always in English. */
const untitledPage = () => tr('Untitled page')
export const isUntitledPage = (title: string) => ['Untitled page', untitledPage()].includes(title)

/** Where a page is: in a book, or in one of its chapters. */
export type PagePlace = { book_id: string; chapter_id: string | null }

const AT_PLACE = 'book_pages WHERE book_id IS :book_id AND chapter_id IS :chapter_id'

/** Every page, the last changed first. */
export function listBookPages(): BookPage[] {
  return allRows(`SELECT * FROM book_pages ORDER BY updated_at DESC`)
}

export function getBookPage(id: string): BookPage | null {
  return oneRow(`SELECT * FROM book_pages WHERE id = :id`, { id })
}

/** The pages in one place, in their order. */
function pagesAt({ book_id, chapter_id }: PagePlace): BookPage[] {
  return allRows(`SELECT * FROM ${AT_PLACE} ORDER BY sort_order, created_at, rowid`, {
    book_id,
    chapter_id,
  })
}

export type BookSection = {
  chapter: BookChapter | null
  pages: BookPage[]
  /** Number in the book of its first page. */
  first: number
}

/** A book from the first page to the last: those without a chapter, then each chapter. */
export function listBookSections(book_id: string): BookSection[] {
  let next = 1
  return [null, ...listChapters(book_id)].map((chapter) => {
    const pages = pagesAt({ book_id, chapter_id: chapter?.id ?? null })
    const first = next
    next += pages.length
    return { chapter, pages, first }
  })
}

export function createBookPage({
  title,
  body,
  source_item_id,
  book_id,
  chapter_id = null,
}: Pick<BookPage, 'title'> & Partial<BookPage> & { book_id: string }): BookPage {
  const now = nowIso()
  const id = insertRow('book_pages', {
    title: title.trim() || untitledPage(),
    body,
    source_item_id,
    book_id,
    chapter_id,
    sort_order: nextPlace(AT_PLACE, { book_id, chapter_id }),
    created_at: now,
    updated_at: now,
  })
  return getBookPage(id)!
}

export function updateBookPage(id: string, patch: Partial<Pick<BookPage, 'title' | 'body'>>): void {
  updateRow('book_pages', id, { ...patch, updated_at: nowIso() })
}

/** Put a page in a place, at a position among the others there; without one, last. */
export function placeBookPage(id: string, place: PagePlace, position = Infinity): void {
  const ids = pagesAt(place)
    .map((p) => p.id)
    .filter((other) => other !== id)
  ids.splice(position, 0, id)
  updateRow('book_pages', id, place)
  saveOrder('book_pages', ids)
}

/** Delete a page (its source Item is left untouched). */
export function deleteBookPage(id: string): void {
  deleteRow('book_pages', id)
}

/* ---------- Links to projects and Topics ---------- */

export type BookPageLink = { kind: 'project' | 'topic'; id: string }

/** What a page is about, in the order it was linked. */
export function listBookPageLinks(pageId: string): (BookPageLink & { title: string })[] {
  return allRows(
    `SELECT l.owner_kind AS kind, l.owner_id AS id, COALESCE(p.name, t.title) AS title
     FROM book_page_links l
     LEFT JOIN projects p ON l.owner_kind = 'project' AND p.id = l.owner_id
     LEFT JOIN topics t ON l.owner_kind = 'topic' AND t.id = l.owner_id
     WHERE l.page_id = :pageId ORDER BY l.rowid`,
    { pageId },
  )
}

export function linkBookPage(pageId: string, { kind, id }: BookPageLink): void {
  write(
    `INSERT OR IGNORE INTO book_page_links (page_id, owner_kind, owner_id)
     VALUES (:pageId, :kind, :id)`,
    { pageId, kind, id },
  )
}

export function unlinkBookPage(pageId: string, { kind, id }: BookPageLink): void {
  write(
    `DELETE FROM book_page_links WHERE page_id = :pageId AND owner_kind = :kind AND owner_id = :id`,
    { pageId, kind, id },
  )
}

/** The pages about a project or a Topic, or kept from an Item. */
export function bookPagesAbout({ kind, id }: BookPageLink | { kind: 'item'; id: string }): BookPage[] {
  return allRows(
    `SELECT * FROM book_pages
     WHERE (:kind = 'item' AND source_item_id = :id) OR id IN (SELECT page_id FROM book_page_links WHERE owner_kind = :kind AND owner_id = :id)
     ORDER BY title COLLATE NOCASE`,
    { kind, id },
  )
}
