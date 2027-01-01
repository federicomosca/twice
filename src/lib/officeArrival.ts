/** When the user got to the office and is expected to leave, on their clock. */
import { officeMinutesPref, officeSkippedDayPref } from './appPrefs'
import { normalizeCalendarDateTime, parseLocalCalendarDateTime } from './calendarDates'
import { formatLocalStamp } from './formatDate'

/** The time proposed: five minutes ago. */
export function defaultOfficeArrival(): string {
  return formatLocalStamp(new Date(Date.now() - 5 * 60 * 1000))
}

/** Monday to Friday: the days the app asks. */
export function isWeekdayLocal(date = new Date()): boolean {
  return date.getDay() >= 1 && date.getDay() <= 5
}

/** “Skip for today”: no more questions until tomorrow. */
export function skipOfficeArrivalToday(): void {
  officeSkippedDayPref.save(formatLocalStamp(new Date()).slice(0, 10))
}

export function isOfficeArrivalSkippedToday(): boolean {
  return officeSkippedDayPref.load() === formatLocalStamp(new Date()).slice(0, 10)
}

export function expectedLeaveAt(arrivedAt: string, minutes = officeMinutesPref.load()): string {
  const leave = parseLocalCalendarDateTime(arrivedAt)
  if (!leave) return arrivedAt
  leave.setMinutes(leave.getMinutes() + minutes)
  return formatLocalStamp(leave)
}

/** What was typed, as it is stored; '' when it is not a full date and time. */
export function normalizeOfficeArrivalInput(value: string): string {
  return /\d[T ]\d/.test(value) ? (normalizeCalendarDateTime(value) ?? '') : ''
}
