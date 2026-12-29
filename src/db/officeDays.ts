/** When the user arrived at the office, day by day: only marks on the Calendar. */
import { formatLocalDay } from '../lib/formatDate'
import { tr } from '../lib/i18n/tr'
import { normalizeOfficeArrivalInput } from '../lib/officeArrival'
import { allRows, nowIso, oneRow, write } from './rows'
import type { OfficeDay } from './types'

export function getOfficeDay(day = formatLocalDay()): OfficeDay | null {
  return oneRow(`SELECT * FROM office_days WHERE day = :day`, { day })
}

/** Save an arrival on its day, in place of the one already there. */
export function saveOfficeArrival(arrivedAt: string, leave_minutes: number): void {
  const arrived_at = normalizeOfficeArrivalInput(arrivedAt)
  if (!arrived_at) throw new Error(tr('Arrival time required'))
  write(
    `INSERT INTO office_days (day, arrived_at, leave_minutes, created_at, updated_at)
     VALUES (:day, :arrived_at, :leave_minutes, :now, :now)
     ON CONFLICT(day) DO UPDATE SET arrived_at = excluded.arrived_at,
       leave_minutes = excluded.leave_minutes, updated_at = excluded.updated_at`,
    { day: arrived_at.slice(0, 10), arrived_at, leave_minutes, now: nowIso() },
  )
}

export function deleteOfficeDay(day: string): void {
  write(`DELETE FROM office_days WHERE day = :day`, { day })
}

/** The days from `first` to `last`, both included. */
export function listOfficeDaysBetween(first: string, last: string): OfficeDay[] {
  return allRows(`SELECT * FROM office_days WHERE day BETWEEN :first AND :last ORDER BY day`, {
    first,
    last,
  })
}
