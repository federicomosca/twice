/** Notes: the Daily Note, one for each day, and all the others. */
import { formatLocalDay } from '../lib/formatDate'
import { pref } from '../lib/pref'
import { allRows, deleteRow, insertRow, nowIso, oneRow, updateRow } from './rows'
import type { Note } from './types'

export function getNote(id: string): Note | null {
  return oneRow(`SELECT * FROM notes WHERE id = :id`, { id })
}

export function createNote(title: string, body = ''): Note {
  const now = nowIso()
  const id = insertRow('notes', {
    title: title.trim(),
    // Up to 3.3.0 the note of today was found by this.
    kind: DAILY_TITLE.test(title) ? 'daily' : 'quick',
    body,
    created_at: now,
    updated_at: now,
  })
  return getNote(id)!
}

export function updateNote(id: string, patch: Partial<Pick<Note, 'title' | 'body'>>): void {
  updateRow('notes', id, { ...patch, updated_at: nowIso() })
}

/** Delete a note, and its imported documents. */
export function deleteNote(id: string): void {
  deleteRow('notes', id)
}

/** Every note with something in it, the last changed first. */
export function listNotes(): Note[] {
  return allRows<Note>(`SELECT * FROM notes ORDER BY updated_at DESC`).filter(
    (note) => !isEmptyDailyNote(note),
  )
}

/** Every note but the one of today, the last changed first. */
export function listOtherNotes(): Note[] {
  return listNotes().filter((note) => !isTodayNote(note))
}

/* ---------- Daily Note ---------- */

/** What makes a Daily Note is its title. In the first versions it was “Quick Note”. */
export const DAILY_TITLE = /^\d{4}-\d{2}-\d{2} (Daily|Quick) Note$/

/** The note of today is written on the Notes page, not on one of its own. */
export function isTodayNote({ title }: Note): boolean {
  return DAILY_TITLE.test(title) && title.startsWith(formatLocalDay())
}

/** A Daily Note is kept only while something is written in it. */
export function isEmptyDailyNote({ title, body }: Pick<Note, 'title' | 'body'>): boolean {
  return DAILY_TITLE.test(title) && !body.trim()
}

const listDailyNotes = () =>
  allRows<Note>(`SELECT * FROM notes WHERE title GLOB '????-??-?? * Note' ORDER BY title`)

/** Change the note of today: it is created with its first text, and goes with the last. */
export function saveTodayNote(body: string): void {
  const today = listDailyNotes().find(isTodayNote)
  if (!today) {
    if (body.trim()) createNote(`${formatLocalDay()} Daily Note`, body)
  } else if (body.trim()) updateNote(today.id, { body })
  else deleteNote(today.id)
}

/** The day of the last Daily Note opened on this computer. */
const lastDayPref = pref('twice.dailyNote.sessionDay', (stored) => stored ?? '')

/**
 * The text of today, when the app starts and when Notes is opened. `newDay`: the
 * day changed since the last time. The empty notes of the other days go.
 */
export function openTodayNote(): { day: string; body: string; newDay: boolean } {
  const notes = listDailyNotes()
  for (const note of notes.filter(isEmptyDailyNote)) deleteNote(note.id)
  const day = formatLocalDay()
  const last = lastDayPref.load()
  lastDayPref.save(day)
  return {
    day,
    body: notes.find(isTodayNote)?.body ?? '',
    newDay: last !== '' && last !== day,
  }
}
