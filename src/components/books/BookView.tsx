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
import { IconPlus } from '../common/KindIcons'
import { PaneBackNav } from '../common/PaneBackNav'
import { TitleInput } from '../common/TitleInput'

/** The page of a book: what it is about, and its pages in order. */
export function BookView({ book }: { book: Book }) {
  const { refresh, askDelete } = useApp()
  const sections = listBookSections(book.id)
  const [newChapterId, setNewChapterId] = useState<string | null>(null)

  const change = (patch: Parameters<typeof updateBook>[1]) => {
    updateBook(book.id, patch)
    refresh()
  }

  return (
    <div className="pane book-pane" style={{ '--book-color': book.color } as CSSProperties}>
      <header className="pane-header">
        <div>
          <PaneBackNav kind={tr('Book')} help="books" fallback={{ kind: 'books' }} />
          <TitleInput
            value={book.title}
            aria-label={tr('Book name')}
            onChange={(title) => change({ title })}
          />
        </div>
        <div className="pane-actions">
          <ColorPicker
            value={book.color}
            title={tr('Book colour')}
            label={tr('{0} color', book.title)}
            onChange={(color) => change({ color })}
          />
          <DeleteButton
            onClick={() =>
              askDelete({
                title: tr('Delete Book “{0}”?', book.title),
                message: tr('Its pages are kept and move to “Loose pages”.'),
                run: () => deleteBook(book.id),
                done: tr('Book deleted'),
                after: { kind: 'books' },
              })
            }
          />
        </div>
      </header>

      <label className="summary-field">
        <span>{tr('Description')}</span>
        <textarea
          rows={2}
          value={book.description}
          placeholder={tr('What this Book is about')}
          onChange={(e) => change({ description: e.target.value })}
        />
      </label>

      <div className="section-head">
        <h2>{tr('Pages')}</h2>
        <button
          type="button"
          className="add-action"
          onClick={() => {
            setNewChapterId(createChapter(book.id, tr('New chapter')))
            refresh()
          }}
        >
          <IconPlus className="kind-icon" />{tr('Chapter')}</button>
      </div>
      {sections.map((section, index) => (
        <Section
          key={section.chapter?.id ?? ''}
          book={book}
          section={section}
          isNew={section.chapter?.id === newChapterId}
          // The first section is for the pages without a chapter.
          canUp={index > 1}
          canDown={index < sections.length - 1}
        />
      ))}
    </div>
  )
}

type SectionProps = {
  book: Book
  section: BookSection
  /** Just added: its name is ready to be typed over. */
  isNew: boolean
  canUp: boolean
  canDown: boolean
}

/** A chapter, or the pages without one. Its pages are dragged to change place. */
function Section({ book, section, isNew, canUp, canDown }: SectionProps) {
  const { open, refresh, askDelete } = useApp()
  const { chapter, pages, first } = section
  /** Where the dragged page would go; `pages.length` is the end. */
  const [dropAt, setDropAt] = useState<number | null>(null)

  /** The position under the pointer: before a row, or after it in its lower half. */
  const positionAt = (e: DragEvent, index: number) => {
    const row = e.currentTarget.getBoundingClientRect()
    return e.clientY > row.top + row.height / 2 ? index + 1 : index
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
      ) : null}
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
              <span className="notes-list-title">{page.title}</span>
            </button>
          </li>
        ))}
      </ol>
      <button
        type="button"
        className="add-inline add-action"
        onClick={() => {
          const page = createBookPage({
            title: '',
            book_id: book.id,
            chapter_id: chapter?.id ?? null,
          })
          refresh()
          open({ kind: 'book-page', id: page.id })
        }}
      >
        <IconPlus className="kind-icon" />{tr('Page')}</button>
    </section>
  )
}
