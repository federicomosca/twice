import type { SqlValue } from 'sql.js'
import { v4 as uuid } from 'uuid'
import { localStampOf } from '../lib/calendarDates'
import { getDatabase, persistDatabase } from './client'
import { allRows, nowIso } from './rows'
import { storedTimeMs } from '../lib/formatDate'

type TimeSubjectKind = 'item' | 'topic'

export type TimeSubject = {
  kind: TimeSubjectKind
  id: string
}

export type TimeEntry = {
  id: string
  item_id: string | null
  topic_id: string | null
  started_at: string
  ended_at: string | null
  note: string
}

function mapTime(r: Record<string, SqlValue>): TimeEntry {
  return {
    id: String(r.id),
    item_id: r.item_id == null ? null : String(r.item_id),
    topic_id: r.topic_id == null ? null : String(r.topic_id),
    started_at: String(r.started_at),
    ended_at: r.ended_at == null ? null : String(r.ended_at),
    note: String(r.note ?? ''),
  }
}

function subjectActivityItemId(subject: TimeSubject): string | null {
  return subject.kind === 'item' ? subject.id : null
}

function subjectActivityDetail(subject: TimeSubject, note = ''): string {
  if (subject.kind === 'topic') {
    return note ? `topic:${subject.id}|${note}` : `topic:${subject.id}`
  }
  return note
}

function parentTopicIdForItem(itemId: string): string | null {
  const row = allRows(`SELECT topic_id FROM items WHERE id = :id`, {
    ':id': itemId,
  })[0]
  if (!row || row.topic_id == null || row.topic_id === '') return null
  return String(row.topic_id)
}

function idsForSubject(subject: TimeSubject): {
  itemId: string | null
  topicId: string | null
} {
  if (subject.kind === 'topic') {
    return { itemId: null, topicId: subject.id }
  }
  return { itemId: subject.id, topicId: parentTopicIdForItem(subject.id) }
}

/** Running-timer match: Topic Start is only topic-level (no item_id). */
export function logActivity(kind: string, itemId: string | null, detail = ''): void {
  const db = getDatabase()
  db.run(
    `INSERT INTO activity_events (id, at, kind, item_id, detail)
     VALUES (:id, :at, :kind, :item_id, :detail)`,
    {
      ':id': uuid(),
      ':at': nowIso(),
      ':kind': kind,
      ':item_id': itemId,
      ':detail': detail,
    },
  )
  persistDatabase()
}

/** The “In progress” Item whose time record is the most recent. */
export function lastWorkedItemId(): string | null {
  const rows = allRows(
    `SELECT i.id AS id FROM time_entries t
     JOIN items i ON i.id = t.item_id
     WHERE i.status = 'in_progress'
     ORDER BY datetime(COALESCE(t.ended_at, t.started_at)) DESC LIMIT 1`,
  )
  return rows[0] ? String(rows[0].id) : null
}

export function getAnyRunningTimer(): TimeEntry | null {
  const rows = allRows(
    `SELECT * FROM time_entries WHERE ended_at IS NULL ORDER BY started_at DESC LIMIT 1`,
  )
  return rows[0] ? mapTime(rows[0]) : null
}

export function entrySubject(entry: TimeEntry): TimeSubject | null {
  if (entry.item_id) return { kind: 'item', id: entry.item_id }
  if (entry.topic_id) return { kind: 'topic', id: entry.topic_id }
  return null
}

/**
 * Set-once local calendar days: item/Topic start on first track; project start
 * on first track of any Topic or Item in that project. Does not persist.
 */
function stampFirstTrackDates(subject: TimeSubject, startedAt: string): void {
  const day = localStampOf(startedAt)
  const db = getDatabase()
  if (subject.kind === 'item') {
    const item = allRows(
      `SELECT project_id, topic_id, start_date FROM items WHERE id = :id`,
      { ':id': subject.id },
    )[0]
    if (!item) return
    if (item.start_date == null || item.start_date === '') {
      db.run(`UPDATE items SET start_date = :day WHERE id = :id`, {
        ':day': day,
        ':id': subject.id,
      })
    }
    if (item.topic_id != null && item.topic_id !== '') {
      db.run(
        `UPDATE topics SET start_date = :day
         WHERE id = :tid AND (start_date IS NULL OR start_date = '')`,
        { ':day': day, ':tid': item.topic_id },
      )
    }
    db.run(
      `UPDATE projects SET start_date = :day
       WHERE id = :pid AND (start_date IS NULL OR start_date = '')`,
      { ':day': day, ':pid': item.project_id },
    )
    return
  }
  const topic = allRows(`SELECT project_id, start_date FROM topics WHERE id = :id`, {
    ':id': subject.id,
  })[0]
  if (!topic) return
  if (topic.start_date == null || topic.start_date === '') {
    db.run(`UPDATE topics SET start_date = :day WHERE id = :id`, {
      ':day': day,
      ':id': subject.id,
    })
  }
  db.run(
    `UPDATE projects SET start_date = :day
     WHERE id = :pid AND (start_date IS NULL OR start_date = '')`,
    { ':day': day, ':pid': topic.project_id },
  )
}

export function startTimer(subject: TimeSubject, note = ''): TimeEntry {
  const running = getAnyRunningTimer()
  if (running) stopTimer(running.id)
  const id = uuid()
  const started = nowIso()
  const { itemId, topicId } = idsForSubject(subject)
  const db = getDatabase()
  db.run(
    `INSERT INTO time_entries (id, item_id, topic_id, started_at, ended_at, note)
     VALUES (:id, :item_id, :topic_id, :started_at, NULL, :note)`,
    {
      ':id': id,
      ':item_id': itemId,
      ':topic_id': topicId,
      ':started_at': started,
      ':note': note,
    },
  )
  logActivity(
    'timer_start',
    subjectActivityItemId(subject),
    subjectActivityDetail(subject, note),
  )
  stampFirstTrackDates(subject, started)
  persistDatabase()
  return {
    id,
    item_id: itemId,
    topic_id: topicId,
    started_at: started,
    ended_at: null,
    note,
  }
}

export function stopTimer(entryId: string): TimeEntry | null {
  const rows = allRows(`SELECT * FROM time_entries WHERE id = :id`, { ':id': entryId })
  if (!rows[0]) return null
  const ended = nowIso()
  const db = getDatabase()
  db.run(`UPDATE time_entries SET ended_at = :ended_at WHERE id = :id`, {
    ':ended_at': ended,
    ':id': entryId,
  })
  const mapped = mapTime({ ...rows[0], ended_at: ended })
  const subject = entrySubject(mapped)
  logActivity(
    'timer_stop',
    subject ? subjectActivityItemId(subject) : null,
    subject ? subjectActivityDetail(subject) : '',
  )
  persistDatabase()
  return mapped
}

export function deleteTimeEntry(entryId: string): boolean {
  const rows = allRows(`SELECT * FROM time_entries WHERE id = :id`, { ':id': entryId })
  if (!rows[0]) return false
  const mapped = mapTime(rows[0])
  const subject = entrySubject(mapped)
  const db = getDatabase()
  db.run(`DELETE FROM time_entries WHERE id = :id`, { ':id': entryId })
  logActivity(
    'timer_delete',
    subject ? subjectActivityItemId(subject) : null,
    subject ? subjectActivityDetail(subject) : '',
  )
  persistDatabase()
  return true
}

export function updateTimeEntry(
  entryId: string,
  patch: { started_at: string; ended_at: string | null },
): TimeEntry | null {
  const rows = allRows(`SELECT * FROM time_entries WHERE id = :id`, { ':id': entryId })
  if (!rows[0]) return null
  const started = patch.started_at.trim()
  if (!started) return null
  const ended =
    patch.ended_at == null || patch.ended_at.trim() === ''
      ? null
      : patch.ended_at.trim()
  if (ended) {
    const startMs = storedTimeMs(started)
    const endMs = storedTimeMs(ended)
    if (endMs < startMs) return null
  }
  const db = getDatabase()
  db.run(
    `UPDATE time_entries SET started_at = :started_at, ended_at = :ended_at WHERE id = :id`,
    {
      ':started_at': started,
      ':ended_at': ended,
      ':id': entryId,
    },
  )
  const mapped = mapTime({
    ...rows[0],
    started_at: started,
    ended_at: ended,
  })
  const subject = entrySubject(mapped)
  logActivity(
    'timer_edit',
    subject ? subjectActivityItemId(subject) : null,
    subject ? subjectActivityDetail(subject) : '',
  )
  persistDatabase()
  return mapped
}

/** Manual backfill entry (start/end required; duration derived from them). */
export function createTimeEntry(
  subject: TimeSubject,
  fields: { started_at: string; ended_at: string; note?: string },
): TimeEntry | null {
  const started = fields.started_at.trim()
  const ended = fields.ended_at.trim()
  if (!started || !ended) return null
  const startMs = storedTimeMs(started)
  const endMs = storedTimeMs(ended)
  if (endMs < startMs) return null
  const id = uuid()
  const note = fields.note ?? ''
  const { itemId, topicId } = idsForSubject(subject)
  const db = getDatabase()
  db.run(
    `INSERT INTO time_entries (id, item_id, topic_id, started_at, ended_at, note)
     VALUES (:id, :item_id, :topic_id, :started_at, :ended_at, :note)`,
    {
      ':id': id,
      ':item_id': itemId,
      ':topic_id': topicId,
      ':started_at': started,
      ':ended_at': ended,
      ':note': note,
    },
  )
  logActivity(
    'timer_add',
    subjectActivityItemId(subject),
    subjectActivityDetail(subject, note),
  )
  stampFirstTrackDates(subject, started)
  persistDatabase()
  return {
    id,
    item_id: itemId,
    topic_id: topicId,
    started_at: started,
    ended_at: ended,
    note,
  }
}

function listTimeEntriesForTopic(topicId: string): TimeEntry[] {
  return allRows(
    `SELECT * FROM time_entries
     WHERE topic_id = :tid
        OR item_id IN (SELECT id FROM items WHERE topic_id = :tid)
     ORDER BY started_at DESC`,
    { ':tid': topicId },
  ).map(mapTime)
}

export function listTimeEntriesFor(subject: TimeSubject): TimeEntry[] {
  if (subject.kind === 'topic') {
    return listTimeEntriesForTopic(subject.id)
  }
  return allRows(
    `SELECT * FROM time_entries WHERE item_id = :sid ORDER BY started_at DESC`,
    { ':sid': subject.id },
  ).map(mapTime)
}

/**
 * Time entries with started_at in [fromInclusive, toExclusive).
 * Pass null for toExclusive to leave the upper bound open.
 */
export function listTimeEntriesInRange(
  fromInclusive: string,
  toExclusive: string | null,
): TimeEntry[] {
  if (toExclusive) {
    return allRows(
      `SELECT * FROM time_entries
       WHERE started_at >= :from AND started_at < :to
       ORDER BY started_at DESC`,
      { ':from': fromInclusive, ':to': toExclusive },
    ).map(mapTime)
  }
  return allRows(
    `SELECT * FROM time_entries WHERE started_at >= :from ORDER BY started_at DESC`,
    { ':from': fromInclusive },
  ).map(mapTime)
}

/** Duration of one timer entry (running timers count until now). */
export function timeEntryMs(entry: TimeEntry, now = Date.now()): number {
  const start = storedTimeMs(entry.started_at)
  const end = entry.ended_at ? storedTimeMs(entry.ended_at) : now
  return Math.max(0, end - start)
}

function sumTracked(where: string, id: string): number {
  return allRows(`SELECT * FROM time_entries WHERE ${where}`, { ':id': id })
    .map(mapTime)
    .reduce((total, entry) => total + timeEntryMs(entry), 0)
}

export function sumTrackedMsForItem(itemId: string): number {
  return sumTracked('item_id = :id', itemId)
}

export function sumTrackedMsForTopic(topicId: string): number {
  return sumTracked(`topic_id = :id OR item_id IN (SELECT id FROM items WHERE topic_id = :id)`, topicId)
}

export function sumTrackedMsForProject(projectId: string): number {
  return sumTracked(
    `item_id IN (SELECT id FROM items WHERE project_id = :id)
     OR topic_id IN (SELECT id FROM topics WHERE project_id = :id)`,
    projectId,
  )
}

export function sumTrackedMsForAccount(accountId: string): number {
  const projects = `SELECT id FROM projects WHERE account_id = :id`
  return sumTracked(
    `item_id IN (SELECT id FROM items WHERE project_id IN (${projects}))
     OR topic_id IN (SELECT id FROM topics WHERE project_id IN (${projects}))`,
    accountId,
  )
}
