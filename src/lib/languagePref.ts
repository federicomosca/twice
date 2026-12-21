/** UI language. English only (Italian removed 2026-12-12). */
export type AppLanguage = 'en'

const KEY = 'twice.language.v1'

/**
 * UI language. Always English — legacy `it` prefs are coerced to `en`.
 */
export function loadLanguagePref(): AppLanguage {
  try {
    // Clear legacy Italian preference so Settings / html lang stay EN.
    const raw = localStorage.getItem(KEY)
    if (raw === 'it' || raw === 'en') {
      localStorage.setItem(KEY, 'en')
    }
  } catch {
    /* ignore */
  }
  return 'en'
}

export function saveLanguagePref(_lang: AppLanguage): void {
  try {
    localStorage.setItem(KEY, 'en')
  } catch {
    /* ignore */
  }
}
