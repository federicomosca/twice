/** Books and their pages (table `book_pages`). */
import type { SqlValue } from 'sql.js'
import { v4 as uuid } from 'uuid'
import { tr } from '../lib/i18n/tr'
import { getDatabase, persistDatabase } from './client'
import { allRows, nowIso } from './rows'
import { ACCOUNT_COLORS, type Book, type Item, type BookPage, type Note } from './types'

function mapBookPage(r: Record<string, SqlValue>): BookPage {
  return {
    id: String(r.id),
    title: String(r.title),
    body: String(r.body ?? ''),
    source_item_id: r.source_item_id == null ? null : String(r.source_item_id),
    book_id: r.book_id == null ? null : String(r.book_id),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  }
}

export function listBookPages(): BookPage[] {
  return allRows(`SELECT * FROM book_pages ORDER BY updated_at DESC`).map(mapBookPage)
}

export function getBookPage(id: string): BookPage | null {
  const rows = allRows(`SELECT * FROM book_pages WHERE id = :id`, { ':id': id })
  return rows[0] ? mapBookPage(rows[0]) : null
}

export const UNTITLED_PAGE = 'Untitled page'

export function createBookPage(input: {
  title: string
  body?: string
  source_item_id?: string | null
  book_id?: string | null
}): BookPage {
  const id = uuid()
  const created_at = nowIso()
  getDatabase().run(
    `INSERT INTO book_pages (id, title, body, source_item_id, book_id, created_at, updated_at)
     VALUES (:id, :title, :body, :source_item_id, :book_id, :created_at, :updated_at)`,
    {
      ':id': id,
      ':title': input.title.trim() || UNTITLED_PAGE,
      ':body': input.body ?? '',
      ':source_item_id': input.source_item_id ?? null,
      ':book_id': input.book_id ?? null,
      ':created_at': created_at,
      ':updated_at': created_at,
    },
  )
  persistDatabase()
  return getBookPage(id)!
}

export function updateBookPage(
  id: string,
  patch: Partial<Pick<BookPage, 'title' | 'body' | 'book_id'>>,
): BookPage {
  const current = getBookPage(id)
  if (!current) throw new Error(tr('Page not found'))
  const next = { ...current, ...patch, updated_at: nowIso() }
  getDatabase().run(
    `UPDATE book_pages SET title = :title, body = :body, book_id = :book_id, updated_at = :updated_at WHERE id = :id`,
    {
      ':id': id,
      ':title': next.title,
      ':body': next.body,
      ':book_id': next.book_id,
      ':updated_at': next.updated_at,
    },
  )
  persistDatabase()
  return getBookPage(id)!
}

function mapBook(r: Record<string, SqlValue>): Book {
  return {
    id: String(r.id),
    title: String(r.title),
    color: String(r.color || ACCOUNT_COLORS[7]),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  }
}

export function listBooks(): Book[] {
  return allRows(`SELECT * FROM books ORDER BY title COLLATE NOCASE`).map(mapBook)
}

export function createBook(title: string): Book {
  const id = uuid()
  const now = nowIso()
  getDatabase().run(
    `INSERT INTO books (id, title, created_at, updated_at)
     VALUES (:id, :title, :now, :now)`,
    { ':id': id, ':title': title.trim() || 'Untitled book', ':now': now },
  )
  persistDatabase()
  return mapBook(allRows(`SELECT * FROM books WHERE id = :id`, { ':id': id })[0])
}

export function renameBook(id: string, title: string): void {
  const t = title.trim()
  if (!t) return
  getDatabase().run(
    `UPDATE books SET title = :t, updated_at = :now WHERE id = :id`,
    { ':id': id, ':t': t, ':now': nowIso() },
  )
  persistDatabase()
}

export function setBookColor(id: string, color: string): void {
  getDatabase().run(
    `UPDATE books SET color = :color, updated_at = :now WHERE id = :id`,
    { ':id': id, ':color': color, ':now': nowIso() },
  )
  persistDatabase()
}

/** Delete a Book; its pages are kept and become ungrouped. */
export function deleteBook(id: string): void {
  const db = getDatabase()
  db.run(`UPDATE book_pages SET book_id = NULL WHERE book_id = :id`, { ':id': id })
  db.run(`DELETE FROM books WHERE id = :id`, { ':id': id })
  persistDatabase()
}

/** Delete a page (its source Item is left untouched). */
export function deleteBookPage(id: string): void {
  if (!getBookPage(id)) throw new Error(tr('Page not found'))
  getDatabase().run(`DELETE FROM book_pages WHERE id = :id`, { ':id': id })
  persistDatabase()
}

/** Editable copy of an item under Learn (Edu). */
export function copyItemToBooks(item: Item): BookPage {
  return createBookPage({
    title: item.title,
    body: item.body,
    source_item_id: item.id,
  })
}

/** Copy a note into Books as an editable page. The note stays where it is. */
export function copyNoteToBooks(note: Note): BookPage {
  return createBookPage({
    title: note.title,
    body: note.body,
  })
}
