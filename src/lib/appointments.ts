/** The days an appointment falls on. */
import type { Appointment, Repeat } from '../db/types'
import { formatLocalDay } from './formatDate'
import { compareText } from './sort'
import { daysAfter, daysBetween } from './today'

/** As the user reads them, in the order they are offered. */
export const REPEATS: [Repeat, string][] = [
  ['daily', 'Every day'],
  ['weekdays', 'Monday to Friday'],
  ['weekly', 'Every week'],
  ['biweekly', 'Every two weeks'],
  ['monthly', 'Every month'],
  ['yearly', 'Every year'],
]

const DAYS = { daily: 1, weekdays: 1, weekly: 7, biweekly: 14 }

/** The same day `n` months later, or the last one of a shorter month. */
function monthsAfter(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  const last = new Date(y, m + n, 0).getDate()
  return formatLocalDay(new Date(y, m - 1 + n, Math.min(d, last)))
}

function monthsBetween(from: string, to: string): number {
  const months = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7))
  return months(to) - months(from)
}

function isWeekend(day: string): boolean {
  return [0, 6].includes(new Date(`${day}T00:00:00`).getDay())
}

type Series = Pick<Appointment, 'day' | 'repeat' | 'repeat_until' | 'skipped_days'>

/** The days it falls on from one to another, both included. */
export function occurrences(appointment: Series, from: string, to: string): string[] {
  const { day, repeat, repeat_until, skipped_days } = appointment
  if (!repeat) return day >= from && day <= to ? [day] : []
  const last = repeat_until && repeat_until < to ? repeat_until : to
  const skipped = skipped_days.split(' ')
  const inMonths = repeat === 'monthly' || repeat === 'yearly'
  const step = inMonths ? (repeat === 'yearly' ? 12 : 1) : DAYS[repeat]
  const nth = (n: number) => (inMonths ? monthsAfter(day, n * step) : daysAfter(day, n * step))
  // Straight to the first one that can be in the period, however old the series is.
  const away = inMonths ? monthsBetween(day, from) : daysBetween(day, from)

  const days: string[] = []
  for (let n = Math.max(0, Math.floor(away / step)); nth(n) <= last; n++) {
    const next = nth(n)
    if (next < from || skipped.includes(next)) continue
    if (repeat === 'weekdays' && isWeekend(next)) continue
    days.push(next)
  }
  return days
}

/** Whether a series has a day at all: its end can come before the first one. */
export function hasDays(appointment: Series): boolean {
  const { day, repeat, repeat_until } = appointment
  return !repeat || !repeat_until || occurrences(appointment, day, repeat_until).length > 0
}

/** An appointment on one of its days. */
export type Occurrence<T extends Appointment = Appointment> = { day: string; appointment: T }

/** All of them in a period: by day, those without a time first. */
export function listOccurrences<T extends Appointment>(
  appointments: T[],
  from: string,
  to: string,
): Occurrence<T>[] {
  const key = ({ day, appointment }: Occurrence<T>) => `${day} ${appointment.start_time ?? ''}`
  return appointments
    .flatMap((appointment) => occurrences(appointment, from, to).map((day) => ({ day, appointment })))
    .sort((a, b) =>
      key(a) === key(b)
        ? compareText(a.appointment.title, b.appointment.title)
        : key(a) < key(b) ? -1 : 1,
    )
}

/** `10:00`, `10:00 – 11:00`, or nothing. */
export function timeRange({ start_time, end_time }: Pick<Appointment, 'start_time' | 'end_time'>): string {
  return [start_time, end_time].filter(Boolean).join(' – ')
}
