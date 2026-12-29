import { useMemo, useState } from 'react'
import { useApp } from '../../app/AppContext'
import { copyNoteToBooks } from '../../db/books'
import {
  deleteNote,
  isEmptyDailyNote,
  listOtherNotes,
  openTodayNote,
  saveTodayNote,
  updateNote,
} from '../../db/notes'
import type { Note } from '../../db/types'
import { formatDateTime } from '../../lib/formatDate'
import { DeleteButton } from '../common/DeleteButton'
import { IconBook } from '../common/KindIcons'
import { DocumentsSection } from '../fields/DocumentsSection'
import { NotesEditor } from './NotesEditor'
import { tr } from '../../lib/i18n/tr'
import { NumberedList } from '../common/NumberedList'
import { PageHeader, RecordHeader } from '../common/PageHeader'
import { AddButton } from '../common/AddButton'

/** Notes page: today’s note to write in at once, and one list of the others. */
export function DailyNotesView() {
  const { open, create, refresh, tick } = useApp()
  const { today, others } = useMemo(
    () => ({ today: openTodayNote(), others: listOtherNotes() }),
    [tick],
  )
  const [query, setQuery] = useState('')
  const needle = query.trim().toLocaleLowerCase()
  const listed = needle
    ? others.filter((n) =>
        [n.title, n.body].some((text) =>
          text.toLocaleLowerCase().includes(needle),
        ),
      )
    : others

  return (
    <div className="pane">
      <PageHeader title={tr('Notes')} help="notes" />

      <div className="daily-note-title">{tr('Quick note')}</div>
      <div className="body-field daily-note-field">
        <NotesEditor
          key={today.day}
          value={today.body}
          rows={12}
          aria-label={tr('Today’s Daily Note')}
          autoFocus
          onChange={(body) => {
            saveTodayNote(body)
            refresh()
          }}
        />
      </div>

      <div className="notes-list-top">
        <AddButton className="notes-new-btn" onClick={() => create({ type: 'note' })}>
          {tr('New note')}
        </AddButton>
        {others.length ? (
          <input
            type="search"
            value={query}
            placeholder={tr('Search notes')}
            aria-label={tr('Search notes')}
            onChange={(e) => setQuery(e.target.value)}
          />
        ) : null}
      </div>

      {listed.length === 0 ? (
        <p className="empty-hint">
          {needle ? tr('No notes match.') : tr('No other Notes yet.')}
        </p>
      ) : (
        <NumberedList rows={listed} onOpen={(id) => open({ kind: 'note', id })} />
      )}
    </div>
  )
}

export function NoteEditorView({ note }: { note: Note }) {
  const { replace, openCreated, refresh, flash, askDelete } = useApp()

  const change = (patch: Partial<Pick<Note, 'title' | 'body'>>) => {
    // An empty note of a past day is not kept.
    if (isEmptyDailyNote({ ...note, body: patch.body ?? note.body })) {
      deleteNote(note.id)
      replace({ kind: 'notes' })
    } else {
      updateNote(note.id, patch)
    }
    refresh()
  }

  const copyToBooks = () => {
    const page = copyNoteToBooks(note)
    refresh()
    flash(tr('Page created — the note stays in Notes'))
    openCreated({ kind: 'book-page', id: page.id })
  }

  return (
    <div className="pane">
      <RecordHeader
        title={note.title}
        titleLabel={tr('Note title')}
        onRename={(title) => change({ title })}
        help="notes"
        fallback={{ kind: 'notes' }}
        actions={
          <>
            <button
              type="button"
              className="ghost notes-book-toggle icon-action"
              title={tr('Copy to Books')}
              aria-label={tr('Copy to Books')}
              onClick={copyToBooks}
            >
              <IconBook className="kind-icon" />
            </button>
            <DeleteButton
              onClick={() =>
                askDelete({
                  title: tr('Delete note “{0}”?', note.title),
                  message: tr('This permanently removes the note.'),
                  run: () => deleteNote(note.id),
                  done: tr('Note deleted'),
                  after: { kind: 'notes' },
                })
              }
            />
          </>
        }
      />
      <p className="muted small">{tr('created ')}{formatDateTime(note.created_at)}{tr(' · updated')}{' '}
        {formatDateTime(note.updated_at)}
      </p>

      <div className="body-field">
        <NotesEditor
          key={note.id}
          value={note.body}
          rows={16}
          aria-label={tr('Note body')}
          onChange={(body) => change({ body })}
        />
      </div>

      <DocumentsSection place={{ kind: 'note', id: note.id }} />
    </div>
  )
}
