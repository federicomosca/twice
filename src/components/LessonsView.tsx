import { listProjectsWithManual } from '../db/manual'
import { useState, type CSSProperties } from 'react'
import type { Book, Item, Lesson } from '../db/types'
import { UNTITLED_LESSON } from '../db/queries'
import { ColorPicker } from './ColorPicker'
import { ConfirmDialog } from './ConfirmDialog'
import { IconPlus, IconTrash, IconManual, IconItem } from './KindIcons'
import { NotesEditor } from './NotesEditor'
import { PaneBackNav } from './PaneBackNav'
import { TitleInput } from './TitleInput'
import { tr } from '../lib/i18n/tr'
import { PageHelp } from './PageHelp'

type ListProps = {
  lessons: Lesson[]
  books: Book[]
  onOpen: (id: string) => void
  onBack: () => void
  backLabel?: string
  /** Create an empty lesson (optionally inside a Book) and open it. */
  onCreateLesson: (bookId: string | null) => void
  onCreateBook: (title: string) => void
  onRenameBook: (id: string, title: string) => void
  onBookColor: (id: string, color: string) => void
  /** Open the Knowledge of a project. */
  onOpenManual: (projectId: string) => void
  onDeleteBook: (id: string) => void
}

const SORT_KEY = 'twice.books.sort'
const SORTS = [
  { id: 'title', label: 'Title A → Z' },
  { id: 'titleDesc', label: 'Title Z → A' },
  { id: 'recent', label: 'Last changed' },
  { id: 'pages', label: 'Most pages' },
] as const
type BookSort = (typeof SORTS)[number]['id']

function loadBookSort(): BookSort {
  const saved = localStorage.getItem(SORT_KEY)
  return SORTS.find((s) => s.id === saved)?.id ?? 'title'
}

/** Books in the chosen order; ties fall back to the title. */
function sortBooks(books: Book[], lessons: Lesson[], sort: BookSort): Book[] {
  const byTitle = (a: Book, b: Book) =>
    a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
  const inBook = (b: Book) => lessons.filter((l) => l.book_id === b.id)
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

export function LessonsListView({
  lessons,
  books,
  onOpen,
  onBack,
  backLabel = tr('Home'),
  onCreateLesson,
  onCreateBook,
  onRenameBook,
  onBookColor,
  onDeleteBook,
  onOpenManual,
}: ListProps) {
  const [newBook, setNewBook] = useState('')
  const [sort, setSort] = useState(loadBookSort)
  const [pendingDelete, setPendingDelete] = useState<Book | null>(null)

  const lessonRows = (list: Lesson[]) => (
    <ol className="notes-numbered-list" start={1}>
      {list.map((l, index) => (
        <li key={l.id}>
          <button type="button" onClick={() => onOpen(l.id)}>
            <span className="notes-list-index" aria-hidden>
              {index + 1}.
            </span>
            <span className="notes-list-title">{l.title}</span>
          </button>
        </li>
      ))}
    </ol>
  )

  const manuals = listProjectsWithManual()
  const bookIds = new Set(books.map((b) => b.id))
  const ungrouped = lessons.filter((l) => !l.book_id || !bookIds.has(l.book_id))

  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav backLabel={backLabel} onBack={onBack} />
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
          onCreateBook(newBook)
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
          onClick={() => onCreateLesson(null)}
        >
          <IconPlus className="kind-icon" />{tr('New page')}</button>
      </form>

      {books.length > 1 ? (
        <label className="book-sort">
          <span className="muted small">{tr('Sort books')}</span>
          <select
            value={sort}
            onChange={(e) => {
              const next = e.target.value as BookSort
              localStorage.setItem(SORT_KEY, next)
              setSort(next)
            }}
          >
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {tr(s.label)}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {lessons.length === 0 && books.length === 0 && manuals.length === 0 ? (
        <p className="empty-hint">{tr('Nothing in Books yet. Create a page, or mark an Item as one.')}</p>
      ) : null}

      <div className="book-grid">
        {/* Made by the app: the Knowledge of each project, not renamed or deleted here. */}
        {manuals.length > 0 ? (
          <details className="book-section has-color manuals-book" open>
            <summary>
              <IconManual className="kind-icon" />
              <span className="book-title-static">{tr('Knowledge')}</span>
              <span className="muted small">{manuals.length}</span>
            </summary>
            <ol className="notes-numbered-list">
              {manuals.map((m, index) => (
                <li key={m.projectId}>
                  <button type="button" onClick={() => onOpenManual(m.projectId)}>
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
        {sortBooks(books, lessons, sort).map((book) => {
          const inBook = lessons.filter((l) => l.book_id === book.id)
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
                    if (v && v !== book.title) onRenameBook(book.id, v)
                    else e.target.value = book.title
                  }}
                />
                <span className="muted small">{inBook.length}</span>
                <span onClick={(e) => e.preventDefault()}>
                  <ColorPicker
                    value={book.color}
                    title={tr('Book colour')}
                    label={tr('{0} color', book.title)}
                    onChange={(color) => onBookColor(book.id, color)}
                  />
                </span>
                <button
                  type="button"
                  className="ghost icon-action"
                  title={tr('New page in this Book')}
                  aria-label={tr('New page in {0}', book.title)}
                  onClick={(e) => {
                    e.preventDefault()
                    onCreateLesson(book.id)
                  }}
                >
                  <IconPlus className="kind-icon" />
                </button>
                <button
                  type="button"
                  className="ghost danger icon-action"
                  title={tr('Delete Book')}
                  aria-label={tr('Delete Book')}
                  onClick={(e) => {
                    e.preventDefault()
                    setPendingDelete(book)
                  }}
                >
                  <IconTrash className="kind-icon" />
                </button>
              </summary>
              {inBook.length ? (
                lessonRows(inBook)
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
            {lessonRows(ungrouped)}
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
            onDeleteBook(pendingDelete.id)
            setPendingDelete(null)
          }}
        />
      ) : null}
    </div>
  )
}

type EditorProps = {
  lesson: Lesson
  books: Book[]
  sourceItem: Item | null
  onChange: (patch: Partial<Pick<Lesson, 'title' | 'body' | 'book_id'>>) => void
  onBack: () => void
  backLabel?: string
  onDelete?: () => void
  onOpenSourceItem: (id: string) => void
}

export function LessonEditorView({
  lesson,
  books,
  sourceItem,
  onChange,
  onBack,
  backLabel = tr('Books'),
  onDelete,
  onOpenSourceItem,
}: EditorProps) {
  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav kind={tr('Books')} help="books" backLabel={backLabel} onBack={onBack} />
          <TitleInput
            value={lesson.title}
            aria-label={tr('Page title')}
            selectOnMount={lesson.title === UNTITLED_LESSON}
            onChange={(title) => onChange({ title })}
          />
        </div>
        {onDelete ? (
          <div className="pane-actions">
            <button
              type="button"
              className="ghost danger icon-action"
              title={tr('Delete')}
              aria-label={tr('Delete')}
              onClick={onDelete}
            >
              <IconTrash className="kind-icon" />
            </button>
          </div>
        ) : null}
      </header>

      <div className="book-row">
        <label className="book-pick">
          <span className="muted small">{tr('Book')}</span>
          <select
            value={lesson.book_id ?? ''}
            onChange={(e) => onChange({ book_id: e.target.value || null })}
            aria-label={tr('Book')}
          >
            <option value="">{tr('Loose pages')}</option>
            {books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
        </label>
        {lesson.source_item_id ? (
          <p className="lesson-source">
            {sourceItem ? (
              <button
                type="button"
                className="manual-open lesson-source-open"
                onClick={() => onOpenSourceItem(lesson.source_item_id!)}
              >
                <IconItem className="kind-icon" />
                <span className="lesson-source-label">{tr('Source item: ')}</span>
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
          key={lesson.id}
          value={lesson.body}
          rows={16}
          aria-label={tr('Page body')}
          onChange={(body) => onChange({ body })}
        />
      </label>
    </div>
  )
}
