import {
  formatLocalDate,
  formatLocalDay,
  formatLocalStamp,
  parseStoredDate,
} from './formatDate.ts'

/** Local calendar day YYYY-MM-DD (Tema / Item start + due). */

export function normalizeCalendarDay(
  value: string | null | undefined,
): string | null {
  if (value == null) return null
  const s = String(value).trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
  return null
}

/**
 * Local datetime `YYYY-MM-DDTHH:mm:ss`. Date-only values get `T00:00:00`.
 */
export function normalizeCalendarDateTime(
  value: string | null | undefined,
): string | null {
  if (value == null) return null
  const s = String(value).trim().replace(' ', 'T')
  if (!s) return null
  const m = s.match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2})(?::(\d{2}))?)?/)
  if (!m) return null
  const day = m[1]
  const hm = m[2] ?? '00:00'
  const sec = m[3] ?? '00'
  return `${day}T${hm}:${sec}`
}

export function storedDueHasTime(value: string | null | undefined): boolean {
  const n = normalizeCalendarDateTime(value)
  return Boolean(n && !n.endsWith('T00:00:00'))
}

export function dueTimePart(value: string | null | undefined): string {
  const n = normalizeCalendarDateTime(value)
  if (!n) return '00:00'
  return n.slice(11, 16)
}

export function combineDue(
  day: string | null | undefined,
  time: string | null | undefined,
  withTime: boolean,
): string | null {
  const d = normalizeCalendarDay(day)
  if (!d) return null
  if (!withTime) return `${d}T00:00:00`
  const raw = String(time ?? '').trim()
  const hm = /^\d{2}:\d{2}/.test(raw) ? raw.slice(0, 5) : '00:00'
  return `${d}T${hm}:00`
}

function parseLocalCalendarDateTime(
  value: string | null | undefined,
): Date | null {
  const n = normalizeCalendarDateTime(value)
  if (!n) return null
  const [datePart, timePart] = n.split('T')
  const [y, m, d] = datePart.split('-').map(Number)
  const [hh, min, sec] = timePart.split(':').map(Number)
  const date = new Date(y, (m ?? 1) - 1, d ?? 1, hh ?? 0, min ?? 0, sec ?? 0, 0)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Display start/end as `2026 may 05 09:41` (local wall, no TZ shift). */
export function formatCalendarDateTime(
  value: string | null | undefined,
): string {
  const d = parseLocalCalendarDateTime(value)
  if (!d) return ''
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${formatLocalDate(d)} ${hh}:${min}`
}

/**
 * Local calendar day of a stored instant (not UTC wall-clock).
 * Date-only `YYYY-MM-DD` values are already calendar days.
 * Local calendar datetimes use the date part as-is.
 */
export function localCalendarDayOf(
  stored: string | null | undefined,
  now = new Date(),
): string {
  if (stored) {
    const trimmed = String(stored).trim()
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed
    const d = parseStoredDate(trimmed)
    if (d) return formatLocalDay(d)
  }
  return formatLocalDay(now)
}

/** Local wall stamp of a UTC-style instant (`nowIso` / time entries). */
export function localStampOf(
  stored: string | null | undefined,
  now = new Date(),
): string {
  if (stored) {
    const d = parseStoredDate(String(stored).trim())
    if (d) return formatLocalStamp(d)
  }
  return formatLocalStamp(now)
}

/** Unique start/due days, in that order. */
export function calendarDaysOf(
  startDate: string | null | undefined,
  dueAt: string | null | undefined,
): string[] {
  const days: string[] = []
  const start = normalizeCalendarDay(startDate)
  const due = normalizeCalendarDay(dueAt)
  if (start) days.push(start)
  if (due && due !== start) days.push(due)
  return days
}

export function isOnCalendarDay(
  startDate: string | null | undefined,
  dueAt: string | null | undefined,
  day: string,
): boolean {
  const key = normalizeCalendarDay(day)
  if (!key) return false
  return calendarDaysOf(startDate, dueAt).includes(key)
}

/** Prefill due from a selected Calendar day. Start/end stay auto. */
export function prefillDueFromDay(day: string): {
  due_at: string | null
} {
  const d = normalizeCalendarDay(day)
  return { due_at: d ? `${d}T00:00:00` : null }
}

function parentDueMax(parentDue: string | null | undefined): Date | null {
  const max = normalizeCalendarDateTime(parentDue)
  if (!max) return null
  if (storedDueHasTime(parentDue)) return parseLocalCalendarDateTime(max)
  return parseLocalCalendarDateTime(`${max.slice(0, 10)}T23:59:59`)
}

/**
 * Item due cannot be later than the parent Tema due.
 * Empty due stays empty; missing parent due does not constrain.
 * Date-only parent (midnight) allows any time on that local day.
 */
export function clampDueToParent(
  due: string | null | undefined,
  parentDue: string | null | undefined,
): string | null {
  const d = normalizeCalendarDateTime(due)
  if (!d) return null
  const maxDate = parentDueMax(parentDue)
  if (!maxDate) return d
  const dueDate = parseLocalCalendarDateTime(d)
  if (!dueDate || dueDate.getTime() <= maxDate.getTime()) return d
  if (storedDueHasTime(parentDue)) return normalizeCalendarDateTime(parentDue)
  return `${normalizeCalendarDay(parentDue)}T23:59:59`
}
