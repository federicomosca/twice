import { useMemo, useState } from 'react'
import { useApp } from '../../app/AppContext'
import { copyNoteToLesson } from '../../db/books'
import {
  deleteNote,
  isCalendarDailyNoteTitle,
  listPastDailyNotes,
  rollDailyNoteIfNeeded,
  saveTodayDailyNoteBody,
  updateNote,
} from '../../db/notes'
import type { Note } from '../../db/types'
import { formatDateTime } from '../../lib/formatDate'
import { DeleteButton } from '../common/DeleteButton'
import { IconBook, IconPlus } from '../common/KindIcons'
import { DocumentsSection } from '../fields/DocumentsSection'
import { NotesEditor } from './NotesEditor'
import { PaneBackNav } from '../common/PaneBackNav'
import { TitleInput } from '../common/TitleInput'
import { tr } from '../../lib/i18n/tr'
import { PageHelp } from '../common/PageHelp'

/** Notes page: today’s note to write in at once, and one list of the others. */
export function DailyNotesView() {
  const { open, create, refresh, tick } = useApp()
  const { note, others } = useMemo(
    () => ({ note: rollDailyNoteIfNeeded().note, others: listPastDailyNotes() }),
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
      <header className="pane-header">
        <div>
          <PaneBackNav />
          <div className="page-title">
            <h1>{tr('Notes')}</h1>
            <PageHelp page="notes" />
          </div>
        </div>
      </header>

      <div className="daily-note-title">{tr('Quick note')}</div>
      <div className="body-field daily-note-field">
        <NotesEditor
          // Not the id: the note gets one only when it is no longer empty.
          key={note.title.slice(0, 10)}
          value={note.body}
          rows={12}
          aria-label={tr('Today’s Daily Note')}
          autoFocus
          onChange={(body) => {
            saveTodayDailyNoteBody(body)
            refresh()
          }}
        />
      </div>

      <div className="notes-list-top">
        <button
          type="button"
          className="ghost add-action notes-new-btn"
          onClick={() => create({ type: 'note', noteKind: 'quick' })}
        >
          <IconPlus className="kind-icon" />{tr('New note')}</button>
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
        <ol className="notes-numbered-list" start={1}>
          {listed.map((n, index) => (
            <li key={n.id}>
              <button type="button" onClick={() => open({ kind: 'note', id: n.id })}>
                <span className="notes-list-index" aria-hidden>
                  {index + 1}.
                </span>
                <span className="notes-list-title">{n.title}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

export function NoteEditorView({ note }: { note: Note }) {
  const { replace, openCreated, refresh, flash, askDelete } = useApp()

  const change = (patch: Partial<Pick<Note, 'title' | 'body'>>) => {
    // An empty note of a past day is not kept.
    if (isCalendarDailyNoteTitle(note.title) && !(patch.body ?? note.body).trim()) {
      deleteNote(note.id)
      replace({ kind: 'notes' })
    } else {
      updateNote(note.id, patch)
    }
    refresh()
  }

  const copyToBooks = () => {
    const page = copyNoteToLesson(note)
    refresh()
    flash(tr('Page created — the note stays in Notes'))
    openCreated({ kind: 'lesson', id: page.id })
  }

  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav help="notes" fallback={{ kind: 'notes' }} />
          <TitleInput
            value={note.title}
            aria-label={tr('Note title')}
            onChange={(title) => change({ title })}
          />
        </div>
        <div className="pane-actions">
          <button
            type="button"
            className="ghost notes-lesson-toggle icon-action"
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
        </div>
      </header>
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
