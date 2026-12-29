import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import {
  deleteBookPage,
  getBook,
  linkBookPage,
  listBookPageLinks,
  listBooks,
  listBookSections,
  listChapters,
  placeBookPage,
  UNTITLED_PAGE,
  unlinkBookPage,
  updateBookPage,
} from '../../db/books'
import { getItem } from '../../db/items'
import type { BookPage, NavSelection } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { DeleteButton } from '../common/DeleteButton'
import { IconItem, IconPlus } from '../common/KindIcons'
import { PaneBackNav } from '../common/PaneBackNav'
import { TitleInput } from '../common/TitleInput'
import { RecordPickerDialog } from '../dialogs/RecordPickerDialog'
import { DocumentsSection } from '../fields/DocumentsSection'
import { NotesEditor } from '../notes/NotesEditor'

/** One page of Books, in a book or loose. */
export function BookPageView({ page }: { page: BookPage }) {
  const { open, refresh, askDelete } = useApp()
  const book = page.book_id ? getBook(page.book_id) : null
  const chapters = book ? listChapters(book.id) : []
  const sourceItem = page.source_item_id ? getItem(page.source_item_id) : null
  const parent: NavSelection = book ? { kind: 'book', id: book.id } : { kind: 'books' }

  const pages = book ? listBookSections(book.id).flatMap((section) => section.pages) : []
  const index = pages.findIndex((p) => p.id === page.id)

  const change = (patch: Parameters<typeof updateBookPage>[1]) => {
    updateBookPage(page.id, patch)
    refresh()
  }
  const place = (book_id: string | null, chapter_id: string | null) => {
    placeBookPage(page.id, { book_id, chapter_id })
    refresh()
  }

  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Books')}
            help="books"
            fallback={parent}
            crumbs={book ? [{ label: book.title, page: parent }] : []}
          />
          <TitleInput
            value={page.title}
            aria-label={tr('Page title')}
            selectOnMount={page.title === UNTITLED_PAGE}
            onChange={(title) => change({ title })}
          />
        </div>
        <div className="pane-actions">
          <DeleteButton
            onClick={() =>
              askDelete({
                title: tr('Delete page “{0}”?', page.title),
                message: tr('This permanently removes the page. The source Item is left untouched.'),
                run: () => deleteBookPage(page.id),
                done: tr('Page deleted'),
                after: parent,
              })
            }
          />
        </div>
      </header>

      <div className="book-row">
        <label className="book-pick">
          <span className="muted small">{tr('Book')}</span>
          <select
            value={book?.id ?? ''}
            onChange={(e) => place(e.target.value || null, null)}
          >
            <option value="">{tr('Loose pages')}</option>
            {listBooks().map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
        </label>
        {chapters.length > 0 ? (
          <label className="book-pick">
            <span className="muted small">{tr('Chapter')}</span>
            <select
              value={page.chapter_id ?? ''}
              onChange={(e) => place(page.book_id, e.target.value || null)}
            >
              <option value="">{tr('— None —')}</option>
              {chapters.map((chapter) => (
                <option key={chapter.id} value={chapter.id}>
                  {chapter.title}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {page.source_item_id ? (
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

      <PageLinks pageId={page.id} />

      <label className="body-field">
        <span>{tr('Notes')}</span>
        <NotesEditor
          key={page.id}
          value={page.body}
          rows={16}
          aria-label={tr('Page body')}
          onChange={(body) => change({ body })}
        />
      </label>

      <DocumentsSection place={{ kind: 'book-page', id: page.id }} />

      {pages.length > 1 ? (
        <nav className="book-turn" aria-label={tr('Pages')}>
          {[pages[index - 1], pages[index + 1]].map((other, side) =>
            other ? (
              <button
                key={side}
                type="button"
                className="ghost"
                title={side === 0 ? tr('Previous page') : tr('Next page')}
                onClick={() => open({ kind: 'book-page', id: other.id })}
              >
                {side === 0 ? `← ${other.title}` : `${other.title} →`}
              </button>
            ) : (
              <span key={side} />
            ),
          )}
        </nav>
      ) : null}
    </div>
  )
}

/** The projects and Topics the page is about. */
function PageLinks({ pageId }: { pageId: string }) {
  const { open, refresh } = useApp()
  const [picking, setPicking] = useState(false)
  return (
    <div className="knowledge-topics">
      <span className="knowledge-topics-label">{tr('Linked to:')}</span>
      {listBookPageLinks(pageId).map((link) => (
        <span className="knowledge-topic" key={`${link.kind}:${link.id}`}>
          <button type="button" onClick={() => open({ kind: link.kind, id: link.id })}>
            {link.title}
          </button>
          <button
            type="button"
            title={tr('Unlink')}
            aria-label={`${tr('Unlink')} · ${link.title}`}
            onClick={() => {
              unlinkBookPage(pageId, link)
              refresh()
            }}
          >
            ×
          </button>
        </span>
      ))}
      <button type="button" className="add-inline add-action" onClick={() => setPicking(true)}>
        <IconPlus className="kind-icon" />{tr('Project or Topic')}</button>
      {picking ? (
        <RecordPickerDialog
          title={tr('Link this page to…')}
          kinds={['project', 'topic']}
          placeholder={tr('Search projects and Topics…')}
          onCancel={() => setPicking(false)}
          onPick={({ kind, id }) => {
            if (kind === 'project' || kind === 'topic') linkBookPage(pageId, { kind, id })
            setPicking(false)
            refresh()
          }}
        />
      ) : null}
    </div>
  )
}
