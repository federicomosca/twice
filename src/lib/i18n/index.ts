import {
  loadLanguagePref,
  saveLanguagePref,
  type AppLanguage,
} from '../languagePref'
import { translate, type MessageKey } from './messages'

export type { MessageKey }
export {
  defaultPageLabel,
  DEFAULT_PAGE_OPTIONS,
  translate,
} from './messages'

export const LANGUAGE_CHANGE_EVENT = 'twice-language-change'

let cached: AppLanguage | null = null

export function getLanguage(): AppLanguage {
  if (cached == null) cached = loadLanguagePref()
  return cached
}

export function setLanguage(lang: AppLanguage): void {
  cached = lang
  saveLanguagePref(lang)
  try {
    document.documentElement.lang = lang
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(LANGUAGE_CHANGE_EVENT))
}

/** Sync `<html lang>` with stored preference (call once at boot). */
export function applyDocumentLanguage(): void {
  const lang = getLanguage()
  try {
    document.documentElement.lang = lang
  } catch {
    /* ignore */
  }
}

export function t(key: MessageKey, lang: AppLanguage = getLanguage()): string {
  return translate(lang, key)
}
