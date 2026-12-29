import { useState } from 'react'
import type { Note } from '../db/types'
import { formatDateTime } from '../lib/formatDate'
import { IconBook, IconPlus, IconTrash } from './KindIcons'
import { DocumentsSection } from './DocumentsSection'
import { NotesEditor } from './NotesEditor'
import { PaneBackNav } from './PaneBackNav'
import { TitleInput } from './TitleInput'
import { tr } from '../lib/i18n/tr'
import { PageHelp } from './PageHelp'

type DailyProps = {
  note: Note
  pastDailyNotes: Note[]
  onChangeBody: (body: string) => void
  onOpenPast: (id: string) => void
  onCreateNote: () => void
  onBack: () => void
}

/** Notes page: today’s note to write in at once, and one list of the others. */
export function DailyNotesView({
  note,
  pastDailyNotes,
  onChangeBody,
  onOpenPast,
  onCreateNote,
  onBack,
}: DailyProps) {
  const [query, setQuery] = useState('')
  const needle = query.trim().toLocaleLowerCase()
  const listed = needle
    ? pastDailyNotes.filter((n) =>
        [n.title, n.body].some((text) =>
          text.toLocaleLowerCase().includes(needle),
        ),
      )
    : pastDailyNotes

  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            backLabel={tr('Home')}
            onBack={onBack}
          />
          <div className="page-title">
            <h1>{tr('Notes')}</h1>
            <PageHelp page="notes" />
          </div>
        </div>
      </header>

      <div className="daily-note-title">{tr('Quick note')}</div>
      <div className="body-field daily-note-field">
        <NotesEditor
          key={note.id}
          value={note.body}
          rows={12}
          aria-label={tr('Today’s Daily Note')}
          autoFocus
          onChange={onChangeBody}
        />
      </div>

      <div className="notes-list-top">
        <button
          type="button"
          className="ghost add-action notes-new-btn"
          onClick={onCreateNote}
        >
          <IconPlus className="kind-icon" />{tr('New note')}</button>
        {pastDailyNotes.length ? (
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
              <button type="button" onClick={() => onOpenPast(n.id)}>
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

type EditorProps = {
  note: Note
  onChange: (patch: Partial<Pick<Note, 'title' | 'body'>>) => void
  onBack: () => void
  backLabel?: string
  onDelete?: () => void
  /** Copy into Books; absent when the vault has no Books. */
  onMarkAsLesson?: () => void
  focusBody?: boolean
  tick?: number
  onDocsChanged?: () => void
  onFlash?: (message: string) => void
}

export function NoteEditorView({
  note,
  onChange,
  onBack,
  backLabel = tr('Notes'),
  onDelete,
  onMarkAsLesson,
  focusBody = false,
  tick,
  onDocsChanged,
  onFlash,
}: EditorProps) {
  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav help="notes" backLabel={backLabel} onBack={onBack} />
          <TitleInput
            value={note.title}
            aria-label={tr('Note title')}
            onChange={(title) => onChange({ title })}
          />
        </div>
        <div className="pane-actions">
          {onMarkAsLesson ? (
            <button
              type="button"
              className="ghost notes-lesson-toggle icon-action"
              title={tr('Copy to Books')}
              aria-label={tr('Copy to Books')}
              onClick={onMarkAsLesson}
            >
              <IconBook className="kind-icon" />
            </button>
          ) : null}
          {onDelete ? (
            <button
              type="button"
              className="ghost danger icon-action"
              title={tr('Delete')}
              aria-label={tr('Delete')}
              onClick={onDelete}
            >
              <IconTrash className="kind-icon" />
            </button>
          ) : null}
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
          autoFocus={focusBody}
          onChange={(body) => onChange({ body })}
        />
      </div>

      <DocumentsSection
        place={{ kind: 'note', id: note.id }}
        tick={tick}
        onChanged={onDocsChanged}
        onFlash={onFlash}
      />
    </div>
  )
}
