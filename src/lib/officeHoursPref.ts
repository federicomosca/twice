/** Time between office arrival and the expected leave marker, in minutes. */
const KEY = 'twice.officeMinutes.v1'

export const DEFAULT_OFFICE_MINUTES = 9 * 60

export function loadOfficeMinutesPref(): number {
  try {
    const minutes = Number(localStorage.getItem(KEY))
    if (Number.isInteger(minutes) && minutes > 0 && minutes < 24 * 60) {
      return minutes
    }
  } catch {
    /* ignore */
  }
  return DEFAULT_OFFICE_MINUTES
}

export function saveOfficeMinutesPref(minutes: number): void {
  try {
    localStorage.setItem(KEY, String(minutes))
  } catch {
    /* ignore */
  }
}

/** `9h`, `8h 30m` */
export function formatOfficeDuration(minutes: number): string {
  const rest = minutes % 60
  return `${Math.floor(minutes / 60)}h${rest ? ` ${rest}m` : ''}`
}
