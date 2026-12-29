/** The week, month or year shown by the Time page. Its end is the first day after it. */
import type { TimePeriod } from './appPrefs'
import { formatLocalDate, monthAbbr } from './formatDate'

export type Range = { start: Date; end: Date }

/** The period holding `day`, or the one `delta` periods away. */
export function periodAround(period: TimePeriod, day: Date, delta = 0): Range {
  const y = day.getFullYear()
  const m = day.getMonth()
  if (period === 'year') {
    return { start: new Date(y + delta, 0, 1), end: new Date(y + delta + 1, 0, 1) }
  }
  if (period === 'month') {
    return { start: new Date(y, m + delta, 1), end: new Date(y, m + delta + 1, 1) }
  }
  const monday = day.getDate() - ((day.getDay() + 6) % 7) + 7 * delta
  return { start: new Date(y, m, monday), end: new Date(y, m, monday + 7) }
}

export function lastDay({ end }: Range): Date {
  return new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1)
}

export function periodLabel(period: TimePeriod, range: Range): string {
  const { start } = range
  if (period === 'year') return String(start.getFullYear())
  if (period === 'month') return `${start.getFullYear()} ${monthAbbr(start.getMonth())}`
  return `${formatLocalDate(start)} – ${formatLocalDate(lastDay(range))}`
}
