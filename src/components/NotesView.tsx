import { useMemo, useState, type ReactNode } from 'react'
import { baseNoteKindForTitle } from '../db/queries'
import type { Note, NoteKind } from '../db/types'
import { formatDateTime } from '../lib/formatDate'
import {
  loadNotesListFilterPref,
  notesFilterIncludes,
  saveNotesListFilterPref,
  toggleNotesFilterKind,
  type NotesListFilter,
} from '../lib/notesListFilterPref'
import {
  IconBook,
  IconDailyNote,
  IconKnowledge,
  IconPage,
  IconPenLine,
  IconPlus,
  IconQuestion,
  IconTrash,
} from './KindIcons'
import { NoteDocumentsSection } from './NoteDocumentsSection'
import { NotesEditor } from './NotesEditor'
import { PaneBackNav } from './PaneBackNav'
import { TitleInput } from './TitleInput'
import { tr } from '../lib/i18n/tr'

type DailyProps = {
  note: Note
  pastDailyNotes: Note[]
  onChangeBody: (body: string) => void
  onOpenPast: (id: string) => void
  onCreateNote: () => void
  /** Save today’s Daily Note into the list early as a Quick Note. */
  onSaveAsQuickNote: () => void
  onBack: () => void
}

function applyListFilter(notes: Note[], filter: NotesListFilter): Note[] {
  if (filter.length === 0) return notes
  const selected = new Set(filter)
  return notes.filter((n) => selected.has(n.kind))
}

function emptyHintForFilter(filter: NotesListFilter): string {
  if (filter.length === 0) return tr('No other Notes yet.')
  if (filter.length === 1) {
    const kind = filter[0]
    if (kind === 'knowledge') {
      return tr('No knowledge notes yet. Mark a note as knowledge from its editor.')
    }
    if (kind === 'question') {
      return tr('No question notes yet. Mark a note as question from its editor.')
    }
    if (kind === 'quick') return tr('No quick notes yet.')
    if (kind === 'daily') return tr('No daily notes yet.')
  }
  const labels = filter.map((k) => {
    if (k === 'knowledge') return 'knowledge'
    if (k === 'question') return 'question'
    if (k === 'quick') return 'quick'
    return 'daily'
  })
  if (labels.length === 2) {
    return tr('No {0} or {1} notes yet.', tr(labels[0]!), tr(labels[1]!))
  }
  return tr('No notes matching the selected filters yet.')
}

type KindChip = {
  kind: NoteKind
  label: string
  className?: string
  icon: ReactNode
}

const KIND_CHIPS: KindChip[] = [
  {
    kind: 'knowledge',
    label: 'Knowledge',
    icon: <IconKnowledge className="kind-icon" />,
  },
  {
    kind: 'question',
    label: 'Question',
    className: 'notes-question-filter',
    icon: <IconQuestion className="kind-icon" />,
  },
  {
    kind: 'quick',
    label: 'Quick',
    className: 'notes-quick-filter',
    icon: <IconPage className="kind-icon" />,
  },
  {
    kind: 'daily',
    label: 'Daily',
    className: 'notes-daily-filter',
    icon: <IconDailyNote className="kind-icon" />,
  },
]

function chipTitle(kind: NoteKind, on: boolean, selectedCount: number): string {
  const name =
    kind === 'knowledge'
      ? 'knowledge'
      : kind === 'question'
        ? 'question'
        : kind === 'quick'
          ? 'quick'
          : 'daily'
  const shown = tr(name)
  if (!on) return tr('Show {0} notes', shown)
  if (selectedCount === 1) {
    return tr('Showing {0} notes only — click to show all', shown)
  }
  return tr('{0} included — click to hide {1} notes', shown[0]!.toUpperCase() + shown.slice(1), shown)
}

/** Notes page: today’s Daily Note textarea + note list (incl. knowledge/question). */
export function DailyNotesView({
  note,
  pastDailyNotes,
  onChangeBody,
  onOpenPast,
  onCreateNote,
  onSaveAsQuickNote,
  onBack,
}: DailyProps) {
  const [listFilter, setListFilter] = useState<NotesListFilter>(
    loadNotesListFilterPref,
  )
  const listed = useMemo(
    () => applyListFilter(pastDailyNotes, listFilter),
    [pastDailyNotes, listFilter],
  )

  const setFilter = (next: NotesListFilter) => {
    setListFilter(next)
    saveNotesListFilterPref(next)
  }

  const canSaveAsQuick = Boolean(note.body.trim())

  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Notes')}
            kindIcon={<IconPenLine className="kind-icon" />}
            backLabel={tr('Home')}
            onBack={onBack}
          />
          <h1>{tr('Notes')}</h1>
        </div>
      </header>

      <div className="body-field daily-note-field">
        <NotesEditor
          value={note.body}
          rows={12}
          placeholder={tr('Today’s Daily Note…')}
          aria-label={tr('Today’s Daily Note')}
          autoFocus
          onChange={onChangeBody}
        />
      </div>

      <div className="daily-note-actions">
        <button
          type="button"
          className="ghost add-action notes-save-quick-btn"
          disabled={!canSaveAsQuick}
          title={
            canSaveAsQuick
              ? tr('Save today’s Daily Note as a Quick Note now and start a fresh Daily Note')
              : tr('Write something in today’s Daily Note first')
          }
          aria-label={tr('Save as Quick Note')}
          onClick={onSaveAsQuickNote}
        >
          <IconDailyNote className="kind-icon" />{tr('Save as Quick Note')}</button>
      </div>

      <div className="notes-list-top">
        <div className="notes-list-toolbar">
          <button
            type="button"
            className="ghost add-action notes-new-btn"
            onClick={onCreateNote}
          >
            <IconPlus className="kind-icon" />{tr('New note')}</button>
          <div className="notes-list-filters" role="group" aria-label={tr('Note kind filters')}>
            {KIND_CHIPS.map((chip) => {
              const on = notesFilterIncludes(listFilter, chip.kind)
              return (
                <button
                  key={chip.kind}
                  type="button"
                  className={[
                    'ghost',
                    'notes-kind-filter',
                    chip.className,
                    on ? 'active' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  title={chipTitle(chip.kind, on, listFilter.length)}
                  aria-pressed={on}
                  aria-label={
                    on
                      ? tr('{0} filter on', tr(chip.label))
                      : tr('Filter to {0} notes', tr(chip.label).toLowerCase())
                  }
                  onClick={() =>
                    setFilter(toggleNotesFilterKind(listFilter, chip.kind))
                  }
                >
                  {chip.icon}
                  <span>{tr(chip.label)}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {listed.length === 0 ? (
        <p className="empty-hint">{emptyHintForFilter(listFilter)}</p>
      ) : (
        <ol className="notes-numbered-list" start={1}>
          {listed.map((n, index) => {
            const isKnowledge = n.kind === 'knowledge'
            const isQuestion = n.kind === 'question'
            const isDaily = n.kind === 'daily'
            const isQuick = n.kind === 'quick'
            return (
              <li
                key={n.id}
                className={
                  isKnowledge
                    ? 'notes-list-item knowledge'
                    : isQuestion
                      ? 'notes-list-item question'
                      : isDaily
                        ? 'notes-list-item daily'
                        : isQuick
                          ? 'notes-list-item quick'
                          : undefined
                }
              >
                <button type="button" onClick={() => onOpenPast(n.id)}>
                  <span className="notes-list-index" aria-hidden>
                    {index + 1}.
                  </span>
                  <span className="notes-list-title">{n.title}</span>
                  {isKnowledge ? (
                    <span className="notes-knowledge-badge" title={tr('Knowledge')}>
                      <IconKnowledge className="kind-icon" />
                      <span>{tr('Knowledge')}</span>
                    </span>
                  ) : isQuestion ? (
                    <span className="notes-question-badge" title={tr('Question')}>
                      <IconQuestion className="kind-icon" />
                      <span>{tr('Question')}</span>
                    </span>
                  ) : isDaily ? (
                    <span className="notes-daily-badge" title={tr('Daily note')}>
                      <IconDailyNote className="kind-icon" />
                      <span>{tr('Daily')}</span>
                    </span>
                  ) : isQuick ? (
                    <span className="notes-quick-badge" title={tr('Quick note')}>
                      <IconPage className="kind-icon" />
                      <span>{tr('Quick')}</span>
                    </span>
                  ) : null}
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}

type EditorProps = {
  note: Note
  onChange: (patch: Partial<Pick<Note, 'title' | 'body' | 'kind'>>) => void
  onBack: () => void
  backLabel?: string
  onDelete?: () => void
  /** Knowledge notes only — copy to Learn and leave Notes. */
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
  const isKnowledge = note.kind === 'knowledge'
  const isQuestion = note.kind === 'question'

  return (
    <div className="pane">
      <header className="pane-header">
        <div>
          <PaneBackNav kind={tr('Note')} backLabel={backLabel} onBack={onBack} />
          <TitleInput
            value={note.title}
            aria-label={tr('Note title')}
            onChange={(title) => onChange({ title })}
          />
        </div>
        <div className="pane-actions">
          <button
            type="button"
            className={`ghost ${isKnowledge ? 'notes-knowledge-toggle active' : 'notes-knowledge-toggle'}`}
            title={
              isKnowledge ? tr('Unmark as knowledge') : tr('Mark as knowledge')
            }
            aria-pressed={isKnowledge}
            onClick={() =>
              onChange({
                kind: isKnowledge
                  ? baseNoteKindForTitle(note.title)
                  : 'knowledge',
              })
            }
          >
            <IconKnowledge className="kind-icon" />
            {isKnowledge ? tr('Knowledge') : tr('Mark as knowledge')}
          </button>
          <button
            type="button"
            className={`ghost ${isQuestion ? 'notes-question-toggle active' : 'notes-question-toggle'}`}
            title={isQuestion ? tr('Unmark as question') : tr('Mark as question')}
            aria-pressed={isQuestion}
            onClick={() =>
              onChange({
                kind: isQuestion
                  ? baseNoteKindForTitle(note.title)
                  : 'question',
              })
            }
          >
            <IconQuestion className="kind-icon" />
            {isQuestion ? tr('Question') : tr('Mark as question')}
          </button>
          {isKnowledge && onMarkAsLesson ? (
            <button
              type="button"
              className="ghost notes-lesson-toggle icon-action"
              title={tr('Learnt something — copy to Learn and leave Notes')}
              aria-label={tr('Learnt something')}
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
          value={note.body}
          rows={16}
          placeholder={tr('Capture the thought…')}
          aria-label={tr('Note body')}
          autoFocus={focusBody}
          onChange={(body) => onChange({ body })}
        />
      </div>

      <NoteDocumentsSection
        noteId={note.id}
        tick={tick}
        onChanged={onDocsChanged}
        onFlash={onFlash}
      />
    </div>
  )
}
