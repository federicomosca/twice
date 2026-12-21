import { useState } from 'react'
import type { Book, Item, Lesson } from '../db/types'
import { ConfirmDialog } from './ConfirmDialog'
import { IconTrash } from './KindIcons'
import { NotesEditor } from './NotesEditor'
import { PaneBackNav } from './PaneBackNav'
import { TitleInput } from './TitleInput'

type ListProps = {
  lessons: Lesson[]
  books: Book[]
  onOpen: (id: string) => void
  onBack: () => void
  onCreateBook: (title: string) => void
  onRenameBook: (id: string, title: string) => void
  onDeleteBook: (id: string) => void
}

export function LessonsListView({
  lessons,
  books,
  onOpen,
  onBack,
  onCreateBook,
  onRenameBook,
  onDeleteBook,
}: ListProps) {
  const [newBook, setNewBook] = useState('')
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

  const bookIds = new Set(books.map((b) => b.id))
  const ungrouped = lessons.filter((l) => !l.book_id || !bookIds.has(l.book_id))

  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <button type="button" className="linkish" onClick={onBack}>
            ← Home
          </button>
          <h1>Learn</h1>
          <p className="muted small">Edu — editable copies of items marked as lessons, grouped in Books.</p>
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
          placeholder="New Book…"
          aria-label="New Book name"
        />
        <button type="submit" disabled={!newBook.trim()}>
          Add Book
        </button>
      </form>

      {lessons.length === 0 && books.length === 0 ? (
        <p className="empty-hint">Nothing in Learn yet. Mark an item as a lesson to create one.</p>
      ) : null}

      {books.map((book) => {
        const inBook = lessons.filter((l) => l.book_id === book.id)
        return (
          <details key={book.id} className="book-section" open>
            <summary>
              <input
                className="book-title"
                key={book.title}
                defaultValue={book.title}
                aria-label="Book name"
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
              <button
                type="button"
                className="ghost danger icon-action"
                title="Delete Book"
                aria-label="Delete Book"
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
              <p className="empty-hint">Empty — open a lesson and pick this Book.</p>
            )}
          </details>
        )
      })}

      {ungrouped.length > 0 ? (
        <details className="book-section" open>
          <summary>
            <span className="book-title-static">
              {books.length ? 'No Book' : 'Lessons'}
            </span>
            <span className="muted small">{ungrouped.length}</span>
          </summary>
          {lessonRows(ungrouped)}
        </details>
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          title={`Delete Book “${pendingDelete.title}”?`}
          message="Its lessons are kept and move to “No Book”."
          confirmLabel="Delete"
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
  backLabel = 'Learn',
  onDelete,
  onOpenSourceItem,
}: EditorProps) {
  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav kind="Learn" backLabel={backLabel} onBack={onBack} />
          <TitleInput
            value={lesson.title}
            aria-label="Learn title"
            onChange={(title) => onChange({ title })}
          />
        </div>
        {onDelete ? (
          <div className="pane-actions">
            <button
              type="button"
              className="ghost danger icon-action"
              title="Delete"
              aria-label="Delete"
              onClick={onDelete}
            >
              <IconTrash className="kind-icon" />
            </button>
          </div>
        ) : null}
      </header>

      {lesson.source_item_id ? (
        <p className="lesson-source">
          {sourceItem ? (
            <button
              type="button"
              className="linkish"
              onClick={() => onOpenSourceItem(lesson.source_item_id!)}
            >
              Source item: {sourceItem.title}
            </button>
          ) : (
            <span className="muted small">Source item no longer available</span>
          )}
        </p>
      ) : null}

      <label className="book-pick">
        <span className="muted small">Book</span>
        <select
          value={lesson.book_id ?? ''}
          onChange={(e) => onChange({ book_id: e.target.value || null })}
          aria-label="Book"
        >
          <option value="">No Book</option>
          {books.map((b) => (
            <option key={b.id} value={b.id}>
              {b.title}
            </option>
          ))}
        </select>
      </label>

      <label className="body-field">
        <span>Notes</span>
        <NotesEditor
          value={lesson.body}
          rows={16}
          placeholder="Learn…"
          aria-label="Learn body"
          onChange={(body) => onChange({ body })}
        />
      </label>
    </div>
  )
}
