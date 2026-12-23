/** English month abbreviations, lowercase (UI date style). */
export const MONTH_ABBR = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
] as const

/** Italian month abbreviations, lowercase (UI date style). */
export const MONTH_ABBR_IT = [
  'gen',
  'feb',
  'mar',
  'apr',
  'mag',
  'giu',
  'lug',
  'ago',
  'set',
  'ott',
  'nov',
  'dic',
] as const

export function monthAbbr(monthIndex: number): string {
  let lang: 'en' | 'it' = 'en'
  try {
    // Lazy import avoided — read pref key directly to keep formatDate free of cycles.
    const raw = localStorage.getItem('twice.language.v1')
    if (raw === 'en') lang = 'en'
    else if (raw === 'it') lang = 'it'
  } catch {
    /* default English */
  }
  const table = lang === 'en' ? MONTH_ABBR : MONTH_ABBR_IT
  return table[monthIndex] ?? (lang === 'en' ? 'jan' : 'gen')
}

/** `2026 may 05` / `2026 mag 05` from local calendar parts (language-aware). */
export function formatYmdParts(year: number, monthIndex: number, day: number): string {
  const mon = monthAbbr(monthIndex)
  return `${year} ${mon} ${String(day).padStart(2, '0')}`
}

/** Format a Date's local calendar day as `2026 may 05`. */
export function formatLocalDate(date: Date): string {
  return formatYmdParts(date.getFullYear(), date.getMonth(), date.getDate())
}

/**
 * Stored instants are UTC wall without `Z` (`Date.toISOString().slice(0, 19)`).
 * Date-only `YYYY-MM-DD` values are calendar days (no TZ shift).
 */
export function parseStoredDate(value: string): Date | null {
  const normalized = value.trim().replace(' ', 'T')
  if (!normalized) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    const [y, m, d] = normalized.split('-').map(Number)
    const date = new Date(y, (m ?? 1) - 1, d ?? 1)
    return Number.isNaN(date.getTime()) ? null : date
  }
  const withTz = /Z$|[+-]\d{2}:?\d{2}$/.test(normalized)
    ? normalized
    : `${normalized}Z`
  const date = new Date(withTz)
  return Number.isNaN(date.getTime()) ? null : date
}

function hasClockTime(normalized: string, original: string): boolean {
  return /T\d{2}:\d{2}/.test(normalized) || / \d{2}:\d{2}/.test(original)
}

/**
 * Display timestamps in the local timezone.
 * Date: `2026 may 05`. With time: `2026 may 05 21:34`.
 */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return ''
  const normalized = value.trim().replace(' ', 'T')
  const d = parseStoredDate(normalized)
  if (!d) {
    return value.replace('T', ' ').slice(0, 16)
  }
  const day = formatLocalDate(d)
  if (hasClockTime(normalized, value)) {
    const hh = String(d.getHours()).padStart(2, '0')
    const min = String(d.getMinutes()).padStart(2, '0')
    return `${day} ${hh}:${min}`
  }
  return day
}

/** Date-only UI: `2026 may 05` (calendar day or local day of an instant). */
export function formatDate(value: string | null | undefined): string {
  if (!value) return ''
  const trimmed = value.trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return formatDateTime(trimmed.slice(0, 10))
  }
  const d = parseStoredDate(trimmed)
  if (!d) return trimmed
  return formatLocalDate(d)
}

/** Local calendar day as `YYYY-MM-DD` (keys, daily notes, date inputs). */
export function formatLocalDay(date = new Date()): string {
  const yyyy = date.getFullYear()
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

/** Local wall clock `YYYY-MM-DDTHH:mm:ss` (calendar start/end/due storage). */
export function formatLocalStamp(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0')
  const min = String(date.getMinutes()).padStart(2, '0')
  const sec = String(date.getSeconds()).padStart(2, '0')
  return `${formatLocalDay(date)}T${hh}:${min}:${sec}`
}

/** Default note title = creation timestamp (local UI format). */
export function formatNoteTitleNow(date = new Date()): string {
  const day = formatLocalDate(date)
  const hh = String(date.getHours()).padStart(2, '0')
  const min = String(date.getMinutes()).padStart(2, '0')
  return `${day} ${hh}:${min}`
}

/**
 * Value for `<input type="datetime-local">` from a stored UTC timestamp.
 * Shows the same local wall clock as {@link formatDateTime}.
 */
export function toDatetimeLocalValue(value: string | null | undefined): string {
  if (!value) return ''
  const d = parseStoredDate(value)
  if (!d) return ''
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`
}

/**
 * Store form from a datetime-local input: local wall → UTC without `Z`
 * (same as `Date.toISOString().slice(0, 19)`).
 */
export function fromDatetimeLocalValue(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  const normalized = trimmed.replace(' ', 'T')
  let local: Date | null = null
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(normalized)) {
    const [datePart, timePart] = normalized.split('T')
    const [y, m, d] = datePart.split('-').map(Number)
    const [hh, min] = timePart.split(':').map(Number)
    local = new Date(y, m - 1, d, hh, min, 0, 0)
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(normalized)) {
    const [datePart, timePart] = normalized.slice(0, 19).split('T')
    const [y, m, d] = datePart.split('-').map(Number)
    const [hh, min, sec] = timePart.split(':').map(Number)
    local = new Date(y, m - 1, d, hh, min, sec, 0)
  }
  if (!local || Number.isNaN(local.getTime())) {
    return normalized.slice(0, 19)
  }
  return local.toISOString().slice(0, 19)
}
