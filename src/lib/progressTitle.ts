import { tr } from './i18n/tr'
import { languagePref } from './appPrefs'

/**
 * Name of a SAL as shown. The automatic one is `YYYY-MM-DD Progress` (read back
 * as `… SAL` in Italian): it becomes `SAL del 23 Dicembre 2026`, or
 * `23 December 2026 Progress`. Any other name is kept.
 */
export function progressTitle(report: { title: string }): string {
  const match = /^(\d{4})-(\d{2})-(\d{2}) (?:Progress|SAL)$/.exec(report.title)
  if (!match) return report.title
  const [, year, month, day] = match.map(Number)
  const italian = languagePref.load() === 'it'
  const name = new Intl.DateTimeFormat(italian ? 'it-IT' : 'en-GB', {
    month: 'long',
  }).format(new Date(year, month - 1, day))
  const date = `${day} ${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`
  // Italian elides before the numbers that start with a vowel: otto, undici.
  return italian && (day === 8 || day === 11)
    ? `SAL dell’${date}`
    : tr('{0} Progress', date)
}
