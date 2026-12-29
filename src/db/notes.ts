/** Notes: the Daily Note, Quick Notes, knowledge and questions. */
import type { SqlValue } from 'sql.js'
import { v4 as uuid } from 'uuid'
import { tr } from '../lib/i18n/tr'
import { getDatabase, persistDatabase } from './client'
import { todayLocalDay } from './progress'
import { allRows, nowIso } from './rows'
import type { Note, NoteKind } from './types'

function inferNoteKind(title: string, stored: SqlValue | undefined): NoteKind {
  if (
    stored === 'daily' ||
    stored === 'quick' ||
    stored === 'knowledge' ||
    stored === 'question'
  ) {
    return stored
  }
  if (/^\d{4}-\d{2}-\d{2} (Daily Note|Quick Note)$/.test(title)) return 'daily'
  return 'knowledge'
}

function mapNote(r: Record<string, SqlValue>): Note {
  const title = String(r.title)
  return {
    id: String(r.id),
    title,
    body: String(r.body ?? ''),
    project_id: r.project_id == null ? null : String(r.project_id),
    kind: inferNoteKind(title, r.kind),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  }
}

/** All notes (daily + knowledge). */
function listNotes(): Note[] {
  return allRows(`SELECT * FROM notes ORDER BY updated_at DESC`).map(mapNote)
}

/**
 * Notes-page list: every note except today’s Daily Note shell
 * (shown in the textarea above). Includes past dailies, Quick Notes
 * (`kind = 'quick'` from “+ New note” / early-save), knowledge- and
 * question-flagged notes. Empty calendar Daily Note shells are never
 * listed (and should not be persisted — see pruneEmptyCalendarDailyNotes).
 */
export function listPastDailyNotes(): Note[] {
  const today = todayLocalDay()
  const todayShellTitles = new Set(dailyTitlesForDay(today))
  return listNotes().filter((n) => {
    if (todayShellTitles.has(n.title)) return false
    if (isCalendarDailyNoteTitle(n.title) && calendarDailyBodyEmpty(n.body)) {
      return false
    }
    return true
  })
}

export function getNote(id: string): Note | null {
  const rows = allRows(`SELECT * FROM notes WHERE id = :id`, { ':id': id })
  return rows[0] ? mapNote(rows[0]) : null
}

export function createNote(
  title: string,
  body = '',
  project_id: string | null = null,
  kind: NoteKind = 'knowledge',
): Note {
  const id = uuid()
  const created_at = nowIso()
  getDatabase().run(
    `INSERT INTO notes (id, title, body, project_id, kind, created_at, updated_at)
     VALUES (:id, :title, :body, :project_id, :kind, :created_at, :updated_at)`,
    {
      ':id': id,
      ':title': title.trim() || 'Untitled',
      ':body': body,
      ':project_id': project_id,
      ':kind': kind,
      ':created_at': created_at,
      ':updated_at': created_at,
    },
  )
  persistDatabase()
  return getNote(id)!
}

const DAILY_SESSION_KEY = 'twice.dailyNote.sessionDay'

const EPHEMERAL_DAILY_ID_PREFIX = 'ephemeral-daily:'

const CALENDAR_DAILY_TITLE_RE =
  /^\d{4}-\d{2}-\d{2} (Daily Note|Quick Note)$/

function dailyTitlesForDay(day: string): string[] {
  return [`${day} Daily Note`, `${day} Quick Note`]
}

/** True for calendar Daily Note titles (incl. legacy Quick Note). */
export function isCalendarDailyNoteTitle(title: string): boolean {
  return CALENDAR_DAILY_TITLE_RE.test(title)
}

function calendarDailyBodyEmpty(body: string): boolean {
  return !body.trim()
}

function makeEphemeralDailyNote(day: string): Note {
  const created_at = nowIso()
  return {
    id: `${EPHEMERAL_DAILY_ID_PREFIX}${day}`,
    title: tr('{0} Daily Note', day),
    body: '',
    project_id: null,
    kind: 'daily',
    created_at,
    updated_at: created_at,
  }
}

/** Find a persisted calendar Daily Note for a day, if any. */
function findDailyNoteForDay(day: string): Note | null {
  for (const candidate of dailyTitlesForDay(day)) {
    const byTitle = allRows(
      `SELECT * FROM notes WHERE title = :title ORDER BY created_at ASC LIMIT 1`,
      { ':title': candidate },
    )
    if (byTitle[0]) {
      const note = mapNote(byTitle[0])
      if (note.kind !== 'daily') {
        getDatabase().run(
          `UPDATE notes SET kind = 'daily' WHERE id = :id`,
          { ':id': note.id },
        )
        persistDatabase()
        return { ...note, kind: 'daily' }
      }
      return note
    }
  }

  // Fallback: same calendar day + Daily/Quick title only (not “+ New note”
  // timestamps like “YYYY-MM-DD HH:MM”).
  const byKind = allRows(
    `SELECT * FROM notes
     WHERE kind = 'daily' AND substr(title, 1, 10) = :day
     ORDER BY created_at ASC`,
    { ':day': day },
  )
  for (const row of byKind) {
    const note = mapNote(row)
    if (isCalendarDailyNoteTitle(note.title)) return note
  }
  return null
}

/**
 * Delete empty calendar Daily Note shells so they never linger in the list.
 * Ordinary “+ New note” rows (non-calendar titles) are left alone.
 */
function pruneEmptyCalendarDailyNotes(): number {
  const rows = allRows(`SELECT * FROM notes`)
  let removed = 0
  for (const row of rows) {
    const note = mapNote(row)
    if (!isCalendarDailyNoteTitle(note.title)) continue
    if (!calendarDailyBodyEmpty(note.body)) continue
    getDatabase().run(`DELETE FROM notes WHERE id = :id`, { ':id': note.id })
    removed += 1
  }
  if (removed) persistDatabase()
  return removed
}

/**
 * Today’s / that day’s Daily Note for the editor.
 * Empty days are not written to the DB — returns an ephemeral shell.
 */
function getOrCreateDailyNoteForDay(day: string): {
  note: Note
  created: boolean
} {
  const existing = findDailyNoteForDay(day)
  if (existing) {
    if (calendarDailyBodyEmpty(existing.body)) {
      // Legacy empty shells: drop and expose an ephemeral editor shell.
      deleteNote(existing.id)
      return { note: makeEphemeralDailyNote(day), created: false }
    }
    return { note: existing, created: false }
  }
  return { note: makeEphemeralDailyNote(day), created: false }
}

/**
 * Autosave for the calendar Daily Note textarea.
 * Creates the row on first non-empty body; deletes when cleared to empty.
 */
function saveCalendarDailyNoteBody(
  day: string,
  body: string,
): { note: Note; deleted: boolean } {
  const existing = findDailyNoteForDay(day)
  if (calendarDailyBodyEmpty(body)) {
    if (existing) deleteNote(existing.id)
    return { note: makeEphemeralDailyNote(day), deleted: Boolean(existing) }
  }
  if (existing) {
    return { note: updateNote(existing.id, { body }), deleted: false }
  }
  return {
    note: createNote(`${day} Daily Note`, body, null, 'daily'),
    deleted: false,
  }
}

export function saveTodayDailyNoteBody(body: string): {
  note: Note
  deleted: boolean
} {
  return saveCalendarDailyNoteBody(todayLocalDay(), body)
}

/**
 * End-of-day roll: if the local calendar day changed since last session,
 * keep a contentful previous Daily Note and open today’s editor shell
 * (ephemeral until typed). Empty shells are pruned, never listed.
 * Call on boot and when opening Notes.
 */
export function rollDailyNoteIfNeeded(): {
  rolled: boolean
  fromDay: string | null
  toDay: string
  note: Note
} {
  const today = todayLocalDay()
  let last: string | null = null
  try {
    last = localStorage.getItem(DAILY_SESSION_KEY)
  } catch {
    /* ignore */
  }

  pruneEmptyCalendarDailyNotes()

  if (last && last !== today) {
    // Contentful previous day stays in the Notes list; empty was pruned.
    const { note } = getOrCreateDailyNoteForDay(today)
    try {
      localStorage.setItem(DAILY_SESSION_KEY, today)
    } catch {
      /* ignore */
    }
    return { rolled: true, fromDay: last, toDay: today, note }
  }

  const { note } = getOrCreateDailyNoteForDay(today)
  try {
    localStorage.setItem(DAILY_SESSION_KEY, today)
  } catch {
    /* ignore */
  }
  return { rolled: false, fromDay: null, toDay: today, note }
}

export function updateNote(
  id: string,
  patch: Partial<Pick<Note, 'title' | 'body' | 'project_id' | 'kind'>>,
): Note {
  const current = getNote(id)
  if (!current) throw new Error(tr('Note not found'))
  const next = { ...current, ...patch, updated_at: nowIso() }
  getDatabase().run(
    `UPDATE notes SET title = :title, body = :body, project_id = :project_id, kind = :kind, updated_at = :updated_at WHERE id = :id`,
    {
      ':id': id,
      ':title': next.title,
      ':body': next.body,
      ':project_id': next.project_id,
      ':kind': next.kind,
      ':updated_at': next.updated_at,
    },
  )
  persistDatabase()
  return getNote(id)!
}

/** Delete a single note (and its imported documents). */
export function deleteNote(id: string): void {
  if (!getNote(id)) throw new Error(tr('Note not found'))
  const db = getDatabase()
  db.run(`DELETE FROM note_documents WHERE note_id = :id`, { ':id': id })
  db.run(`DELETE FROM notes WHERE id = :id`, { ':id': id })
  persistDatabase()
}
