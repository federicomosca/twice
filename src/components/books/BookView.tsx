import { useState, type CSSProperties, type DragEvent } from 'react'
import { useApp } from '../../app/AppContext'
import {
  createBookPage,
  createChapter,
  deleteBook,
  deleteChapter,
  listBookSections,
  moveChapter,
  placeBookPage,
  renameChapter,
  updateBook,
  type BookSection,
} from '../../db/books'
import type { Book } from '../../db/types'
import { acceptInBook, draggedPageId, dragPageInBook } from '../../lib/dnd'
import { tr } from '../../lib/i18n/tr'
import { ColorPicker } from '../common/ColorPicker'
import { DeleteButton } from '../common/DeleteButton'
import { TitleInput } from '../common/TitleInput'
import { RecordHeader } from '../common/PageHeader'
import { AddButton } from '../common/AddButton'
import { DeleteBookDialog } from './DeleteBookDialog'

/** The page of a book: what it is about, and its pages in order. */
export function BookView({ book }: { book: Book }) {
  const { refresh, askDelete } = useApp()
  const sections = listBookSections(book.id)
  const pageCount = sections.reduce((n, { pages }) => n + pages.length, 0)
  const [newChapterId, setNewChapterId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  const change = (patch: Parameters<typeof updateBook>[1]) => {
    updateBook(book.id, patch)
    refresh()
  }

  return (
    <div className="pane book-pane" style={{ '--book-color': book.color } as CSSProperties}>
      <RecordHeader
        title={book.title}
        titleLabel={tr('Book name')}
        onRename={(title) => change({ title })}
        kind={tr('Book')}
        help="books"
        fallback={{ kind: 'books' }}
        actions={
          <>
            <ColorPicker
              value={book.color}
              title={tr('Book colour')}
              label={tr('{0} color', book.title)}
              onChange={(color) => change({ color })}
            />
            <DeleteButton
              onClick={() =>
                pageCount > 0
                  ? setDeleting(true)
                  : askDelete({
                      title: tr('Delete Book “{0}”?', book.title),
                      message: tr('It has no pages.'),
                      run: () => deleteBook(book.id, null),
                      done: tr('Book deleted'),
                      after: { kind: 'books' },
                    })
              }
            />
          </>
        }
      />

      <label className="summary-field">
        <span>{tr('Description')}</span>
        <textarea
          rows={2}
          value={book.description}
          placeholder={tr('What this Book is about')}
          onChange={(e) => change({ description: e.target.value })}
        />
      </label>

      <AddButton
        className="add-tile"
        onClick={() => {
          setNewChapterId(createChapter(book.id, tr('New chapter')))
          refresh()
        }}
      >
        {tr('New chapter')}
      </AddButton>
      {sections.map((section, index) => (
        <Section
          key={section.chapter?.id ?? ''}
          book={book}
          section={section}
          // Without chapters there is nothing to tell apart.
          named={sections.length > 1}
          isNew={section.chapter?.id === newChapterId}
          // The first section is for the pages without a chapter.
          canUp={index > 1}
          canDown={index < sections.length - 1}
        />
      ))}

      {deleting ? (
        <DeleteBookDialog book={book} pages={pageCount} onClose={() => setDeleting(false)} />
      ) : null}
    </div>
  )
}

type SectionProps = {
  book: Book
  section: BookSection
  /** There are chapters: the pages without one say so. */
  named: boolean
  /** Just added: its name is ready to be typed over. */
  isNew: boolean
  canUp: boolean
  canDown: boolean
}

/** A chapter, or the pages without one. Its pages are dragged to change place. */
function Section({ book, section, named, isNew, canUp, canDown }: SectionProps) {
  const { open, refresh, askDelete } = useApp()
  const { chapter, pages, first } = section
  /** Where the dragged page would go; `pages.length` is the end. */
  const [dropAt, setDropAt] = useState<number | null>(null)

  /** The position under the pointer: before a row, or after it in its lower half. */
  const positionAt = (e: DragEvent, index: number) => {
    const row = e.currentTarget.getBoundingClientRect()
    return e.clientY > row.top + row.height / 2 ? index + 1 : index
  }

  const name = chapter?.title ?? (named ? tr('Without a chapter') : tr('Pages'))
  const addPage = () => {
    const page = createBookPage({ title: '', book_id: book.id, chapter_id: chapter?.id ?? null })
    refresh()
    open({ kind: 'book-page', id: page.id })
  }

  const drop = (e: DragEvent) => {
    e.preventDefault()
    const id = draggedPageId(e)
    const from = pages.findIndex((p) => p.id === id)
    const to = dropAt ?? pages.length
    setDropAt(null)
    // The position is counted without the page itself.
    placeBookPage(
      id,
      { book_id: book.id, chapter_id: chapter?.id ?? null },
      from >= 0 && from < to ? to - 1 : to,
    )
    refresh()
  }

  return (
    <section
      className={`book-chapter ${dropAt !== null && pages.length === 0 ? 'drop-target' : ''}`.trim()}
      onDragOver={(e) => {
        // A row has already said where.
        if (!e.defaultPrevented && acceptInBook(e, book.id)) setDropAt(pages.length)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropAt(null)
      }}
      onDrop={drop}
    >
      {chapter ? (
        <div className="book-chapter-head">
          <TitleInput
            value={chapter.title}
            aria-label={tr('Chapter name')}
            selectOnMount={isNew}
            onChange={(title) => {
              renameChapter(chapter.id, title)
              refresh()
            }}
          />
          {(['up', 'down'] as const).map((direction) => {
            const label = direction === 'up' ? tr('Move up') : tr('Move down')
            return (
              <button
                key={direction}
                type="button"
                className="ghost pickup-move"
                disabled={direction === 'up' ? !canUp : !canDown}
                title={label}
                aria-label={`${label} · ${chapter.title}`}
                onClick={() => {
                  moveChapter(chapter, direction)
                  refresh()
                }}
              >
                {direction === 'up' ? '↑' : '↓'}
              </button>
            )
          })}
          <DeleteButton
            title={tr('Delete chapter')}
            onClick={() =>
              askDelete({
                title: tr('Delete chapter “{0}”?', chapter.title),
                message: tr('Its pages stay in the Book, without a chapter.'),
                run: () => deleteChapter(chapter),
                done: tr('Chapter deleted'),
                after: { kind: 'book', id: book.id },
              })
            }
          />
        </div>
      ) : (
        <div className="book-chapter-head">
          <h2 className="muted">{name}</h2>
        </div>
      )}
      <AddButton className="add-tile" aria-label={tr('New page in {0}', name)} onClick={addPage}>
        {tr('New page')}
      </AddButton>
      <ol className="notes-numbered-list">
        {pages.map((page, index) => (
          <li
            key={page.id}
            className={
              dropAt === index
                ? 'drop-before'
                : dropAt === pages.length && index === pages.length - 1
                  ? 'drop-after'
                  : undefined
            }
            onDragOver={(e) => {
              if (acceptInBook(e, book.id)) setDropAt(positionAt(e, index))
            }}
          >
            <button
              type="button"
              draggable
              onDragStart={(e) => dragPageInBook(e, page.id, book.id)}
              onClick={() => open({ kind: 'book-page', id: page.id })}
            >
              <span className="notes-list-index" aria-hidden>
                {first + index}.
              </span>
              <span className="one-line">{page.title}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}
