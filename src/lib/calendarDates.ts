/**
 * Days and times on the user's clock, as they chose them: `2026-05-05T19:34:00`,
 * at midnight when only the day counts. For when something happened, which is
 * stored in UTC, see `formatDate.ts`.
 */
import { formatLocalDateTime } from './formatDate.ts'

type Stored = string | null | undefined

/** `2026-05-05` */
export function normalizeCalendarDay(value: Stored): string | null {
  return /^\d{4}-\d{2}-\d{2}/.exec(value?.trim() ?? '')?.[0] ?? null
}

/** `2026-05-05T19:34:00` */
export function normalizeCalendarDateTime(value: Stored): string | null {
  const parts = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(:\d{2})?)?/.exec(value?.trim() ?? '')
  return parts && `${parts[1]}T${parts[2] ?? '00:00'}${parts[3] ?? ':00'}`
}

export function storedDueHasTime(value: Stored): boolean {
  return !(normalizeCalendarDateTime(value) ?? 'T00:00:00').endsWith('T00:00:00')
}

/** `19:34` */
export function dueTimePart(value: Stored): string {
  return normalizeCalendarDateTime(value)?.slice(11, 16) ?? '00:00'
}

export function parseLocalCalendarDateTime(value: Stored): Date | null {
  const date = new Date(normalizeCalendarDateTime(value) ?? '')
  return Number.isNaN(date.getTime()) ? null : date
}

/** As shown: `2026 may 05 19:34`. */
export function formatCalendarDateTime(value: Stored): string {
  const date = parseLocalCalendarDateTime(value)
  return date ? formatLocalDateTime(date) : ''
}

/** The day it starts and the day it is due, or the only one. */
export function calendarDaysOf(start: Stored, due: Stored): string[] {
  const days = [start, due].map((day) => normalizeCalendarDay(day)).filter((day) => day !== null)
  return [...new Set(days)]
}

/** When an Item is due: not later than its Topic. */
export function clampDueToParent(due: Stored, topicDue: Stored): string | null {
  const wanted = normalizeCalendarDateTime(due)
  const limit = normalizeCalendarDateTime(topicDue)
  if (!wanted || !limit) return wanted
  // A Topic due on a day, without a time, leaves the whole day.
  const last = storedDueHasTime(limit) ? limit : `${limit.slice(0, 10)}T23:59:59`
  return wanted < last ? wanted : last
}
