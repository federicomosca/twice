import { useMemo, type CSSProperties } from 'react'
import { useApp } from '../../app/AppContext'
import {
  createBookPage,
  listBookPages,
  listBooks,
} from '../../db/books'
import { listProjectsWithKnowledge } from '../../db/knowledge'
import type { Book, BookPage } from '../../db/types'
import { usePref } from '../../hooks/usePref'
import { tr } from '../../lib/i18n/tr'
import { plural } from '../../lib/i18n/plural'
import { choicePref } from '../../lib/pref'
import { compareDates, compareText } from '../../lib/sort'
import { IconBook, IconChevronRight, IconKnowledge, IconPage, IconPlus } from '../common/KindIcons'
import { AddButton } from '../common/AddButton'
import { PageHeader } from '../common/PageHeader'

const SORTS = [
  { id: 'title', label: 'Title A → Z' },
  { id: 'titleDesc', label: 'Title Z → A' },
  { id: 'recent', label: 'Last changed' },
  { id: 'pages', label: 'Most pages' },
] as const
type BookSort = (typeof SORTS)[number]['id']

const bookSortPref = choicePref<BookSort>('twice.books.sort', SORTS.map((s) => s.id), 'title')

const pagesOf = (book: Book, bookPages: BookPage[]) => bookPages.filter((page) => page.book_id === book.id)

/** A Book counts as changed when it or one of its pages does. */
const lastChange = (book: Book, bookPages: BookPage[]) =>
  pagesOf(book, bookPages).reduce(
    (last, page) => (page.updated_at > last ? page.updated_at : last),
    book.updated_at,
  )

/** Books in the chosen order; ties fall back to the title. */
function sortBooks(books: Book[], bookPages: BookPage[], sort: BookSort): Book[] {
  const byTitle = (a: Book, b: Book) => compareText(a.title, b.title)
  const count = (b: Book) => pagesOf(b, bookPages).length
  const changed = (b: Book) => lastChange(b, bookPages)
  return [...books].sort((a, b) => {
    if (sort === 'titleDesc') return byTitle(b, a)
    if (sort === 'recent') return compareDates(changed(b), changed(a)) || byTitle(a, b)
    if (sort === 'pages') return count(b) - count(a) || byTitle(a, b)
    return byTitle(a, b)
  })
}

/** The number and its icon, always in the same place: the word would move it. */
function PageCount({ count }: { count: number }) {
  const label = plural(count, 'page', 'pages')
  return (
    <span className="list-row-count muted small" role="img" title={label} aria-label={label}>
      {count}
      <IconPage className="kind-icon" />
    </span>
  )
}

/** One row for each book, under that of the Knowledge of the projects. */
export function BooksView() {
  const { open, create, refresh, tick } = useApp()
  const { bookPages, books, manuals } = useMemo(() => {
    void tick
    return {
      bookPages: listBookPages(),
      books: listBooks(),
      manuals: listProjectsWithKnowledge().length,
    }
  }, [tick])
  const createPage = (book_id: string) => {
    const page = createBookPage({ title: '', book_id })
    refresh()
    open({ kind: 'book-page', id: page.id })
  }
  const [sort, setSort] = usePref(bookSortPref)

  return (
    <div className="pane books-pane">
      <PageHeader title={tr('Books')} help="books" />
      {books.length > 1 ? (
        <label className="inline-choice">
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
      <AddButton className="add-tile" onClick={() => create({ type: 'book' })}>
        {tr('New book')}
      </AddButton>

      <ul className="list-rows">
        {/* First whatever the order: it is not a book, but the way to the Knowledge. */}
        <li className="list-row manuals-row">
          <button type="button" className="list-row-open" onClick={() => open({ kind: 'manuals' })}>
            <IconKnowledge className="kind-icon" />
            <span className="list-row-name one-line">{tr('Project Knowledge')}</span>
            <span className="list-row-count muted small">
              {manuals}
              <IconKnowledge className="kind-icon" />
            </span>
            <IconChevronRight className="kind-icon manuals-go" />
          </button>
        </li>
        {sortBooks(books, bookPages, sort).map((book) => (
          <li key={book.id} className="list-row" style={{ '--book-color': book.color } as CSSProperties}>
            <button
              type="button"
              className="list-row-open book-row-open"
              onClick={() => open({ kind: 'book', id: book.id })}
            >
              <IconBook className="kind-icon" />
              <span className="list-row-name one-line">{book.title}</span>
            </button>
            <PageCount count={pagesOf(book, bookPages).length} />
            <button
              type="button"
              className="ghost icon-action"
              title={tr('New page in this Book')}
              aria-label={tr('New page in {0}', book.title)}
              onClick={() => createPage(book.id)}
            >
              <IconPlus className="kind-icon" />
            </button>
          </li>
        ))}
      </ul>
      {books.length === 0 ? (
        <p className="empty-hint">{tr('No Books yet. Add one for each subject: notes and Items can become its pages.')}</p>
      ) : null}
    </div>
  )
}
