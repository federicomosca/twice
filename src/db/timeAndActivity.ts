/** The time tracked on Items and Topics (table `time_entries`). */
import { localStampOf } from '../lib/calendarDates'
import { storedTimeMs } from '../lib/formatDate'
import { allRows, deleteRow, insertRow, nowIso, oneRow, updateRow, write } from './rows'

/** What time is tracked on. */
export type TimeSubject = { kind: 'item' | 'topic'; id: string }

/** Time of an Item, with the Topic it was in; or of a Topic, without an Item. */
export type TimeEntry = {
  id: string
  item_id: string | null
  topic_id: string | null
  started_at: string
  /** null = still running. */
  ended_at: string | null
}

export function logActivity(kind: string, item_id: string | null, detail = ''): void {
  insertRow('activity_events', { at: nowIso(), kind, item_id, detail })
}

function logTimer(kind: string, { item_id, topic_id }: Pick<TimeEntry, 'item_id' | 'topic_id'>): void {
  logActivity(kind, item_id, item_id ? '' : `topic:${topic_id}`)
}

export function entrySubject({ item_id, topic_id }: TimeEntry): TimeSubject {
  return item_id ? { kind: 'item', id: item_id } : { kind: 'topic', id: topic_id! }
}

/** Duration of an entry; a running one counts until now. */
export function timeEntryMs({ started_at, ended_at }: TimeEntry, now = Date.now()): number {
  return Math.max(0, (ended_at ? storedTimeMs(ended_at) : now) - storedTimeMs(started_at))
}

/* ---------- Read ---------- */

const getTimeEntry = (id: string) =>
  oneRow<TimeEntry>(`SELECT * FROM time_entries WHERE id = :id`, { id })

export function getRunningEntry(): TimeEntry | null {
  return oneRow(`SELECT * FROM time_entries WHERE ended_at IS NULL ORDER BY started_at DESC`)
}

const inItems = (where: string) => `item_id IN (SELECT id FROM items WHERE ${where})`
const inTopics = (where: string) => `topic_id IN (SELECT id FROM topics WHERE ${where})`
const OF_ACCOUNT = 'project_id IN (SELECT id FROM projects WHERE account_id = :id)'

/** The time of a Topic, a project or an account includes that of the Items in it. */
const ENTRIES_OF = {
  item: 'item_id = :id',
  topic: `topic_id = :id OR ${inItems('topic_id = :id')}`,
  project: `${inItems('project_id = :id')} OR ${inTopics('project_id = :id')}`,
  account: `${inItems(OF_ACCOUNT)} OR ${inTopics(OF_ACCOUNT)}`,
}

type Tracked = { kind: keyof typeof ENTRIES_OF; id: string }

/** The latest first. */
export function listTimeEntriesFor({ kind, id }: Tracked): TimeEntry[] {
  return allRows(
    `SELECT * FROM time_entries WHERE ${ENTRIES_OF[kind]} ORDER BY started_at DESC`,
    { id },
  )
}

export function trackedMs(of: Tracked): number {
  return listTimeEntriesFor(of).reduce((total, entry) => total + timeEntryMs(entry), 0)
}

/** The entries started from `from` on and before `to`. */
export function listTimeEntriesInRange(from: string, to: string): TimeEntry[] {
  return allRows(
    `SELECT * FROM time_entries WHERE started_at >= :from AND started_at < :to
     ORDER BY started_at DESC`,
    { from, to },
  )
}

/** The “In progress” Item whose time record is the most recent. */
export function lastWorkedItemId(): string | null {
  const last = oneRow<{ id: string }>(
    `SELECT i.id FROM time_entries t JOIN items i ON i.id = t.item_id
     WHERE i.status = 'in_progress'
     ORDER BY datetime(COALESCE(t.ended_at, t.started_at)) DESC LIMIT 1`,
  )
  return last?.id ?? null
}

/* ---------- Write ---------- */

function addTimeEntry({ kind, id }: TimeSubject, started_at: string, ended_at: string | null): void {
  const item = kind === 'item' && oneRow(`SELECT topic_id FROM items WHERE id = :id`, { id })
  const on = item ? { item_id: id, topic_id: item.topic_id as string | null } : { item_id: null, topic_id: id }
  insertRow('time_entries', { ...on, started_at, ended_at })
  logTimer(ended_at ? 'timer_add' : 'timer_start', on)

  // The first time tracked is the start of the Item, of its Topic and of its project.
  const starts = (table: string, where: string) =>
    write(
      `UPDATE ${table} SET start_date = :day WHERE COALESCE(start_date, '') = '' AND ${where}`,
      { ...on, day: localStampOf(started_at) },
    )
  starts('items', 'id = :item_id')
  starts('topics', 'id = :topic_id')
  starts(
    'projects',
    `id IN (SELECT project_id FROM items WHERE id = :item_id
            UNION SELECT project_id FROM topics WHERE id = :topic_id)`,
  )
}

/** One timer at a time: the running one stops. */
export function startTimer(subject: TimeSubject): void {
  stopTimer()
  addTimeEntry(subject, nowIso(), null)
}

export function stopTimer(): void {
  const running = getRunningEntry()
  if (!running) return
  updateRow('time_entries', running.id, { ended_at: nowIso() })
  logTimer('timer_stop', running)
}

const isPeriod = (start: string, end: string | null) =>
  Boolean(start) && (!end || storedTimeMs(end) >= storedTimeMs(start))

/** Add time already spent. False when the end comes before the start. */
export function createTimeEntry(
  subject: TimeSubject,
  { started_at, ended_at }: { started_at: string; ended_at: string },
): boolean {
  if (!ended_at || !isPeriod(started_at, ended_at)) return false
  addTimeEntry(subject, started_at, ended_at)
  return true
}

/** False when the end comes before the start. */
export function updateTimeEntry(
  id: string,
  { started_at, ended_at }: Pick<TimeEntry, 'started_at' | 'ended_at'>,
): boolean {
  if (!isPeriod(started_at, ended_at)) return false
  updateRow('time_entries', id, { started_at, ended_at })
  const entry = getTimeEntry(id)
  if (entry) logTimer('timer_edit', entry)
  return true
}

export function deleteTimeEntry(id: string): void {
  const entry = getTimeEntry(id)
  if (!entry) return
  deleteRow('time_entries', id)
  logTimer('timer_delete', entry)
}
