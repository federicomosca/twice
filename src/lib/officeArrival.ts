import { formatDate, formatLocalDay } from './formatDate'
import { loadOfficeMinutesPref } from './officeHoursPref'

/** Local wall-clock ISO `YYYY-MM-DDTHH:MM:SS` (no Z, no UTC shift). */
export function localDateTimeIso(date = new Date()): string {
  const yyyy = date.getFullYear()
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  const hh = String(date.getHours()).padStart(2, '0')
  const min = String(date.getMinutes()).padStart(2, '0')
  const ss = String(date.getSeconds()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}`
}

/** Default office arrival = now − 5 minutes (local). */
export function defaultOfficeArrival(date = new Date()): string {
  return localDateTimeIso(new Date(date.getTime() - 5 * 60 * 1000))
}

/**
 * Local Monday–Friday (office days). Weekend = Saturday/Sunday.
 * Used to gate the first-open arrival prompt (Calendar can still set weekends).
 */
export function isWeekdayLocal(date = new Date()): boolean {
  const dow = date.getDay() // 0 = Sunday … 6 = Saturday
  return dow >= 1 && dow <= 5
}

/**
 * Parse office / wall-clock local datetime (no TZ conversion).
 * Date-only values use local midnight.
 */
function parseLocalDateTime(value: string): Date | null {
  const normalized = value.trim().replace(' ', 'T')
  const m = normalized.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?$/,
  )
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const hh = Number(m[4] ?? 0)
  const min = Number(m[5] ?? 0)
  const ss = Number(m[6] ?? 0)
  const date = new Date(y, mo - 1, d, hh, min, ss, 0)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Expected leave = arrival + the time set in Settings (local wall clock). */
export function expectedLeaveAt(
  arrivedAt: string,
  minutes = loadOfficeMinutesPref(),
): string {
  const d = parseLocalDateTime(arrivedAt)
  if (!d) return arrivedAt
  d.setMinutes(d.getMinutes() + minutes)
  return localDateTimeIso(d)
}

/** Calendar day (YYYY-MM-DD) for a stored local datetime. */
export function dayOfLocalDateTime(value: string): string {
  const d = parseLocalDateTime(value)
  return d ? formatLocalDay(d) : value.slice(0, 10)
}

/** HH:MM from local wall-clock storage (no TZ conversion). */
export function formatClock(value: string): string {
  const normalized = value.trim().replace(' ', 'T')
  return normalized.length >= 16 ? normalized.slice(11, 16) : normalized
}

/**
 * Display office timestamp as local wall clock: `2026 may 05 08:34`.
 * Does not treat the stored value as UTC.
 */
export function formatOfficeDateTime(value: string | null | undefined): string {
  if (!value) return ''
  const normalized = value.trim().replace(' ', 'T')
  const day = formatDate(normalized.slice(0, 10))
  if (normalized.length >= 16) {
    return `${day} ${formatClock(normalized)}`
  }
  return day
}

/**
 * Value for `<input type="datetime-local">` from office wall-clock storage.
 * Keeps the same HH:mm (no UTC shift).
 */
export function toOfficeDatetimeLocalValue(
  value: string | null | undefined,
): string {
  if (!value) return ''
  const normalized = normalizeOfficeArrivalInput(value)
  if (normalized) return normalized.slice(0, 16)
  const fallback = value.trim().replace(' ', 'T')
  return fallback.length >= 16 ? fallback.slice(0, 16) : fallback
}

/**
 * Normalize datetime-local (or stored) input to local wall-clock vault form.
 * Idempotent — no UTC conversion (`toISOString` must not be used here).
 */
export function normalizeOfficeArrivalInput(value: string): string {
  const trimmed = value.trim().replace(' ', 'T')
  if (!trimmed) return ''
  const m = trimmed.match(
    /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::(\d{2}))?(?:\.\d+)?$/,
  )
  if (!m) return ''
  const sec = m[3] ?? '00'
  return `${m[1]}T${m[2]}:${sec}`
}

/**
 * One step of the legacy bug: stored UTC wall (no Z) → local wall clock.
 * Office arrival used to run `fromDatetimeLocalValue` in the dialog and again
 * in upsert, so repair applies this twice (see migrate).
 */
export function utcWallToLocalWall(value: string): string {
  const normalized = value.trim().replace(' ', 'T')
  if (!normalized) return value
  const withTz = /Z$|[+-]\d{2}:?\d{2}$/.test(normalized)
    ? normalized
    : `${normalized.slice(0, 19)}Z`
  const d = new Date(withTz)
  if (Number.isNaN(d.getTime())) return value
  return localDateTimeIso(d)
}

/**
 * Undo the double local→UTC shift from the old normalize path.
 * Idempotent only when gated by schema user_version (do not re-run).
 */
export function repairDoubleUtcShiftedOfficeArrival(value: string): string {
  return utcWallToLocalWall(utcWallToLocalWall(value))
}
