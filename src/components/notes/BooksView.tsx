import { useMemo, useState, type CSSProperties } from 'react'
import { useApp } from '../../app/AppContext'
import {
  createBook,
  createBookPage,
  deleteBook,
  deleteBookPage,
  listBooks,
  listBookPages,
  renameBook,
  setBookColor,
  UNTITLED_PAGE,
  updateBookPage,
} from '../../db/books'
import { getItem } from '../../db/items'
import { listProjectsWithKnowledge } from '../../db/knowledge'
import type { Book, BookPage } from '../../db/types'
import { DeleteButton } from '../common/DeleteButton'
import { ColorPicker } from '../common/ColorPicker'
import { ConfirmDialog } from '../dialogs/ConfirmDialog'
import { IconPlus, IconKnowledge, IconItem } from '../common/KindIcons'
import { NotesEditor } from './NotesEditor'
import { PaneBackNav } from '../common/PaneBackNav'
import { TitleInput } from '../common/TitleInput'
import { tr } from '../../lib/i18n/tr'
import { PageHelp } from '../common/PageHelp'
import { choicePref } from '../../lib/pref'
import { usePref } from '../../hooks/usePref'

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
  const byTitle = (a: Book, b: Book) =>
    a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
  const inBook = (b: Book) => bookPages.filter((l) => l.book_id === b.id)
  // A Book counts as changed when it or one of its pages does.
  const changed = (b: Book) =>
    inBook(b).reduce((last, l) => (l.updated_at > last ? l.updated_at : last), b.updated_at)
  return [...books].sort((a, b) => {
    if (sort === 'titleDesc') return byTitle(b, a)
    if (sort === 'recent') return changed(b).localeCompare(changed(a)) || byTitle(a, b)
    if (sort === 'pages') return inBook(b).length - inBook(a).length || byTitle(a, b)
    return byTitle(a, b)
  })
}

export function BooksView() {
  const { open, refresh, tick } = useApp()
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
  const [pendingDelete, setPendingDelete] = useState<Book | null>(null)

  const bookPageRows = (list: BookPage[]) => (
    <ol className="notes-numbered-list" start={1}>
      {list.map((l, index) => (
        <li key={l.id}>
          <button type="button" onClick={() => open({ kind: 'book-page', id: l.id })}>
            <span className="notes-list-index" aria-hidden>
              {index + 1}.
            </span>
            <span className="notes-list-title">{l.title}</span>
          </button>
        </li>
      ))}
    </ol>
  )

  const bookIds = new Set(books.map((b) => b.id))
  const ungrouped = bookPages.filter((l) => !l.book_id || !bookIds.has(l.book_id))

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
          createBook(newBook)
          refresh()
          setNewBook('')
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
          <details className="book-section has-color knowledge-book" open>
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
          const inBook = bookPages.filter((l) => l.book_id === book.id)
          return (
            <details key={book.id}
              className="book-section has-color"
              style={{ '--book-color': book.color } as CSSProperties}
              open
            >
              <summary>
                <input
                  className="book-title"
                  key={book.title}
                  defaultValue={book.title}
                  aria-label={tr('Book name')}
                  onClick={(e) => e.preventDefault()}
                  onKeyDown={(e) => {
                    e.stopPropagation()
                    if (e.key === 'Enter') e.currentTarget.blur()
                  }}
                  onBlur={(e) => {
                    const v = e.target.value.trim()
                    if (!v || v === book.title) {
                      e.target.value = book.title
                      return
                    }
                    renameBook(book.id, v)
                    refresh()
                  }}
                />
                <span className="muted small">{inBook.length}</span>
                <span onClick={(e) => e.preventDefault()}>
                  <ColorPicker
                    value={book.color}
                    title={tr('Book colour')}
                    label={tr('{0} color', book.title)}
                    onChange={(color) => {
                      setBookColor(book.id, color)
                      refresh()
                    }}
                  />
                </span>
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
                <DeleteButton
                  title={tr('Delete Book')}
                  onClick={(e) => {
                    e.preventDefault()
                    setPendingDelete(book)
                  }}
                />
              </summary>
              {inBook.length ? (
                bookPageRows(inBook)
              ) : (
                <p className="empty-hint">{tr('Empty — add a page with +, or open one and pick this Book.')}</p>
              )}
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
            {bookPageRows(ungrouped)}
          </details>
        ) : null}
      </div>

      {pendingDelete ? (
        <ConfirmDialog
          title={tr('Delete Book “{0}”?', pendingDelete.title)}
          message={tr('Its pages are kept and move to “Loose pages”.')}
          confirmLabel={tr('Delete')}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            deleteBook(pendingDelete.id)
            refresh()
            setPendingDelete(null)
          }}
        />
      ) : null}
    </div>
  )
}

export function BookPageView({ bookPage }: { bookPage: BookPage }) {
  const { open, refresh, askDelete } = useApp()
  const sourceItem = bookPage.source_item_id ? getItem(bookPage.source_item_id) : null
  const change = (patch: Partial<Pick<BookPage, 'title' | 'body' | 'book_id'>>) => {
    updateBookPage(bookPage.id, patch)
    refresh()
  }
  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav kind={tr('Books')} help="books" fallback={{ kind: 'books' }} />
          <TitleInput
            value={bookPage.title}
            aria-label={tr('Page title')}
            selectOnMount={bookPage.title === UNTITLED_PAGE}
            onChange={(title) => change({ title })}
          />
        </div>
        <div className="pane-actions">
          <DeleteButton
            onClick={() =>
              askDelete({
                title: tr('Delete page “{0}”?', bookPage.title),
                message: tr('This permanently removes the page. The source Item is left untouched.'),
                run: () => deleteBookPage(bookPage.id),
                done: tr('Page deleted'),
                after: { kind: 'books' },
              })
            }
          />
        </div>
      </header>

      <div className="book-row">
        <label className="book-pick">
          <span className="muted small">{tr('Book')}</span>
          <select
            value={bookPage.book_id ?? ''}
            onChange={(e) => change({ book_id: e.target.value || null })}
            aria-label={tr('Book')}
          >
            <option value="">{tr('Loose pages')}</option>
            {listBooks().map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
        </label>
        {bookPage.source_item_id ? (
          <p className="book-page-source">
            {sourceItem ? (
              <button
                type="button"
                className="knowledge-open book-page-source-open"
                onClick={() => open({ kind: 'item', id: sourceItem.id })}
              >
                <IconItem className="kind-icon" />
                <span className="book-page-source-label">{tr('Source item: ')}</span>
                {sourceItem.title}
              </button>
            ) : (
              <span className="muted small">{tr('Source Item no longer available')}</span>
            )}
          </p>
        ) : null}
      </div>

      <label className="body-field">
        <span>{tr('Notes')}</span>
        <NotesEditor
          key={bookPage.id}
          value={bookPage.body}
          rows={16}
          aria-label={tr('Page body')}
          onChange={(body) => change({ body })}
        />
      </label>
    </div>
  )
}
