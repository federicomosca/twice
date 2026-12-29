/**
 * Two kinds of time are stored. An instant (when something happened) is UTC
 * without `Z`: `2026-05-05T19:34:00`, read here. A day or time chosen by the user
 * (due dates, arrivals) is the one on their clock: see `calendarDates.ts`.
 */
import { languagePref } from './appPrefs'

/** English month abbreviations, lowercase (UI date style). */
export const MONTH_ABBR = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')

/** Italian month abbreviations, lowercase (UI date style). */
export const MONTH_ABBR_IT = 'gen feb mar apr mag giu lug ago set ott nov dic'.split(' ')

export function monthAbbr(monthIndex: number): string {
  return (languagePref.load() === 'it' ? MONTH_ABBR_IT : MONTH_ABBR)[monthIndex] ?? ''
}

export const twoDigits = (n: number) => String(n).padStart(2, '0')

/** `21:34` */
export function formatLocalTime(date: Date): string {
  return `${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`
}

/** `2026 may 05`, `2026 mag 05` in Italian. */
export function formatLocalDate(date: Date): string {
  return `${date.getFullYear()} ${monthAbbr(date.getMonth())} ${twoDigits(date.getDate())}`
}

/** `2026 may 05 21:34`: also the title of a new note. */
export function formatLocalDateTime(date = new Date()): string {
  return `${formatLocalDate(date)} ${formatLocalTime(date)}`
}

/** `2026-05-05`: how a day is stored. */
export function formatLocalDay(date = new Date()): string {
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`
}

/** `2026-05-05T21:34:00`: how a time on the user's clock is stored. */
export function formatLocalStamp(date = new Date()): string {
  return `${formatLocalDay(date)}T${formatLocalTime(date)}:${twoDigits(date.getSeconds())}`
}

/** `2026-05-05-213400`: for the name of a file. */
export const fileStamp = () => formatLocalStamp().replace('T', '-').replaceAll(':', '')

/** An instant, as it is stored. */
export function toStoredIso(date: Date): string {
  return date.toISOString().slice(0, 19)
}

export function nowIso(): string {
  return toStoredIso(new Date())
}

/** The date of a stored instant, or of a stored day (`YYYY-MM-DD`, at midnight). */
export function parseStoredDate(value: string): Date | null {
  const text = value.trim().replace(' ', 'T')
  if (!text) return null
  const isDay = /^\d{4}-\d{2}-\d{2}$/.test(text)
  const hasZone = /Z$|[+-]\d{2}:?\d{2}$/.test(text)
  // Without a zone, JavaScript reads a date with a time as local.
  const date = new Date(isDay ? `${text}T00:00:00` : hasZone ? text : `${text}Z`)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Milliseconds of a stored instant; now when it is not one. */
export function storedTimeMs(value: string): number {
  return parseStoredDate(value)?.getTime() ?? Date.now()
}

/** A stored instant as shown: `2026 may 05 21:34`, or `2026 may 05` for a day. */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return ''
  const date = parseStoredDate(value)
  if (!date) return value.replace('T', ' ').slice(0, 16)
  return /[T ]\d{2}:\d{2}/.test(value.trim()) ? formatLocalDateTime(date) : formatLocalDate(date)
}

/** The same, without the date when it is today: `14:32`. */
export function formatRecent(value: string): string {
  const date = parseStoredDate(value)
  const today = date && formatLocalDate(date) === formatLocalDate(new Date())
  return today ? formatLocalTime(date) : formatDateTime(value)
}

/** The day of a stored value as shown: `2026 may 05`. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return ''
  const text = value.trim()
  const date = parseStoredDate(/^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : text)
  return date ? formatLocalDate(date) : text
}

/** A stored instant as the value of an `<input type="datetime-local">`. */
export function toDatetimeLocalValue(value: string | null | undefined): string {
  const date = value ? parseStoredDate(value) : null
  return date ? formatLocalStamp(date).slice(0, 16) : ''
}

/** The opposite: what is typed in that input as a stored instant, or ''. */
export function fromDatetimeLocalValue(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : toStoredIso(date)
}
