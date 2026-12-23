import type { BindParams, SqlValue } from 'sql.js'
import { v4 as uuid } from 'uuid'
import { localStampOf } from '../lib/calendarDates'
import { getDatabase, persistDatabase } from './client'

export type TimeSubjectKind = 'item' | 'tema'

export type TimeSubject = {
  kind: TimeSubjectKind
  id: string
}

export type TimeEntry = {
  id: string
  item_id: string | null
  tema_id: string | null
  started_at: string
  ended_at: string | null
  note: string
}

export type ActivityEvent = {
  id: string
  at: string
  kind: string
  item_id: string | null
  detail: string
}

function allRows(sql: string, params: BindParams = {}): Record<string, SqlValue>[] {
  const db = getDatabase()
  const stmt = db.prepare(sql)
  stmt.bind(params)
  const rows: Record<string, SqlValue>[] = []
  while (stmt.step()) rows.push(stmt.getAsObject())
  stmt.free()
  return rows
}

function mapTime(r: Record<string, SqlValue>): TimeEntry {
  return {
    id: String(r.id),
    item_id: r.item_id == null ? null : String(r.item_id),
    tema_id: r.tema_id == null ? null : String(r.tema_id),
    started_at: String(r.started_at),
    ended_at: r.ended_at == null ? null : String(r.ended_at),
    note: String(r.note ?? ''),
  }
}

function nowIso(): string {
  return new Date().toISOString().slice(0, 19)
}

function subjectActivityItemId(subject: TimeSubject): string | null {
  return subject.kind === 'item' ? subject.id : null
}

function subjectActivityDetail(subject: TimeSubject, note = ''): string {
  if (subject.kind === 'tema') {
    return note ? `tema:${subject.id}|${note}` : `tema:${subject.id}`
  }
  return note
}

function parentTemaIdForItem(itemId: string): string | null {
  const row = allRows(`SELECT tema_id FROM items WHERE id = :id`, {
    ':id': itemId,
  })[0]
  if (!row || row.tema_id == null || row.tema_id === '') return null
  return String(row.tema_id)
}

function idsForSubject(subject: TimeSubject): {
  itemId: string | null
  temaId: string | null
} {
  if (subject.kind === 'tema') {
    return { itemId: null, temaId: subject.id }
  }
  return { itemId: subject.id, temaId: parentTemaIdForItem(subject.id) }
}

/** Running-timer match: Tema Start is only tema-level (no item_id). */
function subjectMatchSql(subject: TimeSubject): {
  clause: string
  params: BindParams
} {
  if (subject.kind === 'item') {
    return {
      clause: 'item_id = :sid',
      params: { ':sid': subject.id },
    }
  }
  return {
    clause: 'tema_id = :sid AND item_id IS NULL',
    params: { ':sid': subject.id },
  }
}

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

export function getRunningTimer(subject: TimeSubject): TimeEntry | null {
  const { clause, params } = subjectMatchSql(subject)
  const rows = allRows(
    `SELECT * FROM time_entries WHERE ${clause} AND ended_at IS NULL
     ORDER BY started_at DESC LIMIT 1`,
    params,
  )
  return rows[0] ? mapTime(rows[0]) : null
}

export function getAnyRunningTimer(): TimeEntry | null {
  const rows = allRows(
    `SELECT * FROM time_entries WHERE ended_at IS NULL ORDER BY started_at DESC LIMIT 1`,
  )
  return rows[0] ? mapTime(rows[0]) : null
}

export function entrySubject(entry: TimeEntry): TimeSubject | null {
  if (entry.item_id) return { kind: 'item', id: entry.item_id }
  if (entry.tema_id) return { kind: 'tema', id: entry.tema_id }
  return null
}

/**
 * Set-once local calendar days: item/Tema start on first track; project start
 * on first track of any Tema or Item in that project. Does not persist.
 */
function stampFirstTrackDates(subject: TimeSubject, startedAt: string): void {
  const day = localStampOf(startedAt)
  const db = getDatabase()
  if (subject.kind === 'item') {
    const item = allRows(
      `SELECT project_id, tema_id, start_date FROM items WHERE id = :id`,
      { ':id': subject.id },
    )[0]
    if (!item) return
    if (item.start_date == null || item.start_date === '') {
      db.run(`UPDATE items SET start_date = :day WHERE id = :id`, {
        ':day': day,
        ':id': subject.id,
      })
    }
    if (item.tema_id != null && item.tema_id !== '') {
      db.run(
        `UPDATE temi SET start_date = :day
         WHERE id = :tid AND (start_date IS NULL OR start_date = '')`,
        { ':day': day, ':tid': item.tema_id },
      )
    }
    db.run(
      `UPDATE projects SET start_date = :day
       WHERE id = :pid AND (start_date IS NULL OR start_date = '')`,
      { ':day': day, ':pid': item.project_id },
    )
    return
  }
  const tema = allRows(`SELECT project_id, start_date FROM temi WHERE id = :id`, {
    ':id': subject.id,
  })[0]
  if (!tema) return
  if (tema.start_date == null || tema.start_date === '') {
    db.run(`UPDATE temi SET start_date = :day WHERE id = :id`, {
      ':day': day,
      ':id': subject.id,
    })
  }
  db.run(
    `UPDATE projects SET start_date = :day
     WHERE id = :pid AND (start_date IS NULL OR start_date = '')`,
    { ':day': day, ':pid': tema.project_id },
  )
}

export function startTimer(subject: TimeSubject, note = ''): TimeEntry {
  const running = getAnyRunningTimer()
  if (running) stopTimer(running.id)
  const id = uuid()
  const started = nowIso()
  const { itemId, temaId } = idsForSubject(subject)
  const db = getDatabase()
  db.run(
    `INSERT INTO time_entries (id, item_id, tema_id, started_at, ended_at, note)
     VALUES (:id, :item_id, :tema_id, :started_at, NULL, :note)`,
    {
      ':id': id,
      ':item_id': itemId,
      ':tema_id': temaId,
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
    tema_id: temaId,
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
    const startMs = parseEntryMs(started)
    const endMs = parseEntryMs(ended)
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
  const startMs = parseEntryMs(started)
  const endMs = parseEntryMs(ended)
  if (endMs < startMs) return null
  const id = uuid()
  const note = fields.note ?? ''
  const { itemId, temaId } = idsForSubject(subject)
  const db = getDatabase()
  db.run(
    `INSERT INTO time_entries (id, item_id, tema_id, started_at, ended_at, note)
     VALUES (:id, :item_id, :tema_id, :started_at, :ended_at, :note)`,
    {
      ':id': id,
      ':item_id': itemId,
      ':tema_id': temaId,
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
    tema_id: temaId,
    started_at: started,
    ended_at: ended,
    note,
  }
}

export function listTimeEntriesForTema(temaId: string): TimeEntry[] {
  return allRows(
    `SELECT * FROM time_entries
     WHERE tema_id = :tid
        OR item_id IN (SELECT id FROM items WHERE tema_id = :tid)
     ORDER BY started_at DESC`,
    { ':tid': temaId },
  ).map(mapTime)
}

export function listTimeEntriesFor(subject: TimeSubject): TimeEntry[] {
  if (subject.kind === 'tema') {
    return listTimeEntriesForTema(subject.id)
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

function parseEntryMs(iso: string): number {
  const withZ = /Z$|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`
  const t = Date.parse(withZ)
  return Number.isFinite(t) ? t : Date.now()
}

/** Duration of one timer entry (running timers count until now). */
export function timeEntryMs(entry: TimeEntry, now = Date.now()): number {
  const start = parseEntryMs(entry.started_at)
  const end = entry.ended_at ? parseEntryMs(entry.ended_at) : now
  return Math.max(0, end - start)
}

/** Tracked badge / rollup label — includes seconds (e.g. `13m 05s`). */
export function formatTrackedDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  if (totalSec <= 0) return '0s'
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  if (h > 0) {
    return m === 0 && s === 0 ? `${h}h` : `${h}h ${m}m ${pad(s)}s`
  }
  if (m > 0) {
    return `${m}m ${pad(s)}s`
  }
  return `${s}s`
}

export function sumTrackedMsForTema(temaId: string, now = Date.now()): number {
  const ids = allRows(`SELECT id FROM items WHERE tema_id = :tid`, {
    ':tid': temaId,
  }).map((r) => String(r.id))
  const idSet = new Set(ids)
  const rows = allRows(`SELECT * FROM time_entries`).map(mapTime)
  let total = 0
  for (const entry of rows) {
    if (entry.tema_id === temaId) {
      total += timeEntryMs(entry, now)
      continue
    }
    if (entry.item_id && idSet.has(entry.item_id)) {
      total += timeEntryMs(entry, now)
    }
  }
  return total
}

export function sumTrackedMsForProject(projectId: string, now = Date.now()): number {
  const itemIds = allRows(`SELECT id FROM items WHERE project_id = :pid`, {
    ':pid': projectId,
  }).map((r) => String(r.id))
  const temaIds = allRows(`SELECT id FROM temi WHERE project_id = :pid`, {
    ':pid': projectId,
  }).map((r) => String(r.id))
  const itemSet = new Set(itemIds)
  const temaSet = new Set(temaIds)
  const rows = allRows(`SELECT * FROM time_entries`).map(mapTime)
  let total = 0
  for (const entry of rows) {
    if (entry.item_id && itemSet.has(entry.item_id)) {
      total += timeEntryMs(entry, now)
      continue
    }
    if (entry.tema_id && temaSet.has(entry.tema_id)) {
      total += timeEntryMs(entry, now)
    }
  }
  return total
}

export function sumTrackedMsForAccount(accountId: string, now = Date.now()): number {
  const itemIds = allRows(
    `SELECT i.id FROM items i
     JOIN projects p ON p.id = i.project_id
     WHERE p.account_id = :aid`,
    { ':aid': accountId },
  ).map((r) => String(r.id))
  const temaIds = allRows(
    `SELECT t.id FROM temi t
     JOIN projects p ON p.id = t.project_id
     WHERE p.account_id = :aid`,
    { ':aid': accountId },
  ).map((r) => String(r.id))
  const itemSet = new Set(itemIds)
  const temaSet = new Set(temaIds)
  const rows = allRows(`SELECT * FROM time_entries`).map(mapTime)
  let total = 0
  for (const entry of rows) {
    if (entry.item_id && itemSet.has(entry.item_id)) {
      total += timeEntryMs(entry, now)
      continue
    }
    if (entry.tema_id && temaSet.has(entry.tema_id)) {
      total += timeEntryMs(entry, now)
    }
  }
  return total
}
