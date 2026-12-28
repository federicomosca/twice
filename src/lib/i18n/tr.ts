/**
 * Visible text is written in English where it is used; `tr` looks up the
 * Italian for it. `{0}`, `{1}`… stand for the values that follow. A text with
 * no translation shows in English.
 */
import { loadLanguagePref } from '../languagePref'
import { CHANGELOG_IT } from './changelogIt'
import { IT } from './it'

export function tr(text: string, ...values: unknown[]): string {
  const key = text.trim()
  const found = loadLanguagePref() === 'it' ? (IT[key] ?? CHANGELOG_IT[key]) : undefined
  // Keep the spaces that separate this text from its neighbours.
  const shown = found == null ? text : text.replace(key, () => found)
  return values.length === 0
    ? shown
    : shown.replace(/\{(\d+)\}/g, (all, i) =>
        Number(i) < values.length ? String(values[Number(i)] ?? '') : all,
      )
}
