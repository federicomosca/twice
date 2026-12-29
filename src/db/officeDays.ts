/** When the user arrived at the office, day by day. */
import type { SqlValue } from 'sql.js'
import { tr } from '../lib/i18n/tr'
import { dayOfLocalDateTime, normalizeOfficeArrivalInput } from '../lib/officeArrival'
import { getDatabase, persistDatabase } from './client'
import { todayLocalDay } from './progress'
import { allRows, nowIso } from './rows'
import type { OfficeDay } from './types'

function mapOfficeDay(r: Record<string, SqlValue>): OfficeDay {
  return {
    day: String(r.day),
    arrived_at: String(r.arrived_at),
    leave_minutes: r.leave_minutes == null ? null : Number(r.leave_minutes),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  }
}

export function getOfficeDay(day: string): OfficeDay | null {
  const rows = allRows(`SELECT * FROM office_days WHERE day = :day`, {
    ':day': day,
  })
  return rows[0] ? mapOfficeDay(rows[0]) : null
}

export function getTodayOfficeDay(): OfficeDay | null {
  return getOfficeDay(todayLocalDay())
}

/**
 * Upsert office arrival for the arrival’s calendar day.
 * Does not create time_entries — Calendar markers only.
 */
export function upsertOfficeArrival(
  arrivedAt: string,
  leaveMinutes: number,
): OfficeDay {
  const arrived_at = normalizeOfficeArrivalInput(arrivedAt)
  if (!arrived_at) throw new Error(tr('Arrival time required'))
  const day = dayOfLocalDateTime(arrived_at)
  const existing = getOfficeDay(day)
  const updated_at = nowIso()
  if (existing) {
    getDatabase().run(
      `UPDATE office_days SET arrived_at = :arrived_at, leave_minutes = :leave_minutes, updated_at = :updated_at WHERE day = :day`,
      {
        ':day': day,
        ':arrived_at': arrived_at,
        ':leave_minutes': leaveMinutes,
        ':updated_at': updated_at,
      },
    )
    persistDatabase()
    return getOfficeDay(day)!
  }
  const created_at = updated_at
  getDatabase().run(
    `INSERT INTO office_days (day, arrived_at, leave_minutes, created_at, updated_at)
     VALUES (:day, :arrived_at, :leave_minutes, :created_at, :updated_at)`,
    {
      ':day': day,
      ':arrived_at': arrived_at,
      ':leave_minutes': leaveMinutes,
      ':created_at': created_at,
      ':updated_at': updated_at,
    },
  )
  persistDatabase()
  return getOfficeDay(day)!
}

/** Remove office arrival for a calendar day (markers only). */
export function deleteOfficeDay(day: string): void {
  getDatabase().run(`DELETE FROM office_days WHERE day = :day`, { ':day': day })
  persistDatabase()
}

/**
 * Office days whose arrival day falls in [fromDay, toDay] (inclusive YYYY-MM-DD).
 * Callers that need leave spillover should widen the fromDay by one day.
 */
export function listOfficeDaysBetween(
  fromDay: string,
  toDay: string,
): OfficeDay[] {
  return allRows(
    `SELECT * FROM office_days
     WHERE day >= :fromDay AND day <= :toDay
     ORDER BY day ASC`,
    { ':fromDay': fromDay, ':toDay': toDay },
  ).map(mapOfficeDay)
}
