import { useMemo, useState, type CSSProperties } from 'react'
import { useApp } from '../../app/AppContext'
import {
  createBook,
  createBookPage,
  listBookPages,
  listBooks,
  listBookSections,
} from '../../db/books'
import { listProjectsWithKnowledge } from '../../db/knowledge'
import type { Book, BookPage } from '../../db/types'
import { usePref } from '../../hooks/usePref'
import { tr } from '../../lib/i18n/tr'
import { choicePref } from '../../lib/pref'
import { compareDates, compareText } from '../../lib/sort'
import { IconKnowledge, IconBook, IconPlus } from '../common/KindIcons'
import { PageHelp } from '../common/PageHelp'
import { PaneBackNav } from '../common/PaneBackNav'

const SORTS = [
  { id: 'title', label: 'Title A → Z' },
  { id: 'titleDesc', label: 'Title Z → A' },
  { id: 'recent', label: 'Last changed' },
  { id: 'pages', label: 'Most pages' },
] as const
type BookSort = (typeof SORTS)[number]['id']

const bookSortPref = choicePref<BookSort>('twice.books.sort', SORTS.map((s) => s.id), 'title')

/** Books in the chosen order; ties fall back to the title. */
function sortBooks(books: Book[], bookPages: BookPage[], sort: BookSort): Book[] {
  const byTitle = (a: Book, b: Book) => compareText(a.title, b.title)
  const inBook = (b: Book) => bookPages.filter((page) => page.book_id === b.id)
  // A Book counts as changed when it or one of its pages does.
  const changed = (b: Book) =>
    inBook(b).reduce((last, page) => (page.updated_at > last ? page.updated_at : last), b.updated_at)
  return [...books].sort((a, b) => {
    if (sort === 'titleDesc') return byTitle(b, a)
    if (sort === 'recent') return compareDates(changed(b), changed(a)) || byTitle(a, b)
    if (sort === 'pages') return inBook(b).length - inBook(a).length || byTitle(a, b)
    return byTitle(a, b)
  })
}

/** Every book with its pages, the loose pages and the Knowledge of each project. */
export function BooksView() {
  const { open, openCreated, refresh, tick } = useApp()
  const { bookPages, books, knowledge } = useMemo(
    () => ({ bookPages: listBookPages(), books: listBooks(), knowledge: listProjectsWithKnowledge() }),
    [tick],
  )
  const createPage = (book_id: string | null) => {
    const page = createBookPage({ title: '', book_id })
    refresh()
    open({ kind: 'book-page', id: page.id })
  }
  const [newBook, setNewBook] = useState('')
  const [sort, setSort] = usePref(bookSortPref)

  /** `first` is the number of the first one: it goes on from chapter to chapter. */
  const pageRows = (pages: BookPage[], first = 1) => (
    <ol className="notes-numbered-list">
      {pages.map((page, index) => (
        <li key={page.id}>
          <button type="button" onClick={() => open({ kind: 'book-page', id: page.id })}>
            <span className="notes-list-index" aria-hidden>
              {first + index}.
            </span>
            <span className="notes-list-title">{page.title}</span>
          </button>
        </li>
      ))}
    </ol>
  )

  const bookIds = new Set(books.map((b) => b.id))
  const ungrouped = bookPages.filter((page) => !page.book_id || !bookIds.has(page.book_id))

  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav />
          <div className="page-title">
            <h1>{tr('Books')}</h1>
            <PageHelp page="books" />
          </div>
        </div>
      </header>

      <form
        className="book-new"
        onSubmit={(e) => {
          e.preventDefault()
          if (!newBook.trim()) return
          const book = createBook(newBook)
          refresh()
          setNewBook('')
          openCreated({ kind: 'book', id: book.id })
        }}
      >
        <input
          value={newBook}
          onChange={(e) => setNewBook(e.target.value)}
          placeholder={tr('New Book…')}
          aria-label={tr('New Book name')}
        />
        <button type="submit" className="ghost add-action" disabled={!newBook.trim()}>{tr('Add Book')}</button>
        <button
          type="button"
          className="add-action"
          onClick={() => createPage(null)}
        >
          <IconPlus className="kind-icon" />{tr('New page')}</button>
      </form>

      {books.length > 1 ? (
        <label className="book-sort">
          <span className="muted small">{tr('Sort books')}</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as BookSort)}
          >
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {tr(s.label)}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {bookPages.length === 0 && books.length === 0 && knowledge.length === 0 ? (
        <p className="empty-hint">{tr('Nothing in Books yet. Create a page, or mark an Item as one.')}</p>
      ) : null}

      <div className="book-grid">
        {/* Made by the app: the Knowledge of each project, not renamed or deleted here. */}
        {knowledge.length > 0 ? (
          <details className="book-section knowledge-book" open>
            <summary>
              <IconKnowledge className="kind-icon" />
              <span className="book-title-static">{tr('Knowledge')}</span>
              <span className="muted small">{knowledge.length}</span>
            </summary>
            <ol className="notes-numbered-list">
              {knowledge.map((m, index) => (
                <li key={m.projectId}>
                  <button type="button" onClick={() => open({ kind: 'knowledge', id: m.projectId })}>
                    <span className="notes-list-index" aria-hidden>
                      {index + 1}.
                    </span>
                    <span className="notes-list-title">{m.name}</span>
                  </button>
                </li>
              ))}
            </ol>
          </details>
        ) : null}
        {sortBooks(books, bookPages, sort).map((book) => {
          const sections = listBookSections(book.id)
          const count = sections.reduce((n, { pages }) => n + pages.length, 0)
          return (
            <details
              key={book.id}
              className="book-section"
              style={{ '--book-color': book.color } as CSSProperties}
              open
            >
              <summary>
                <IconBook className="kind-icon" />
                <button
                  type="button"
                  className="book-open"
                  title={tr('Open this Book')}
                  onClick={(e) => {
                    e.preventDefault()
                    open({ kind: 'book', id: book.id })
                  }}
                >
                  {book.title}
                </button>
                <span className="muted small">{count}</span>
                <button
                  type="button"
                  className="ghost icon-action"
                  title={tr('New page in this Book')}
                  aria-label={tr('New page in {0}', book.title)}
                  onClick={(e) => {
                    e.preventDefault()
                    createPage(book.id)
                  }}
                >
                  <IconPlus className="kind-icon" />
                </button>
              </summary>
              {book.description.trim() ? (
                <p className="book-description muted small">{book.description}</p>
              ) : null}
              {sections.map(({ chapter, pages, first }) => (
                <section key={chapter?.id ?? ''}>
                  {chapter ? <h3 className="book-chapter-name">{chapter.title}</h3> : null}
                  {pageRows(pages, first)}
                </section>
              ))}
              {count === 0 ? (
                <p className="empty-hint">{tr('Empty — add a page with +, or open one and pick this Book.')}</p>
              ) : null}
            </details>
          )
        })}

        {ungrouped.length > 0 ? (
          <details className="book-section" open>
            <summary>
              <span className="book-title-static">
                {books.length ? tr('Loose pages') : tr('Pages')}
              </span>
              <span className="muted small">{ungrouped.length}</span>
            </summary>
            {pageRows(ungrouped)}
          </details>
        ) : null}
      </div>
    </div>
  )
}
