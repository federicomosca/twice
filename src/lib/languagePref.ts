/** UI language, machine-local. English unless Italian was chosen. */
export type AppLanguage = 'en' | 'it'

const KEY = 'twice.language.v1'

export function loadLanguagePref(): AppLanguage {
  try {
    return localStorage.getItem(KEY) === 'it' ? 'it' : 'en'
  } catch {
    return 'en'
  }
}

export function saveLanguagePref(lang: AppLanguage): void {
  try {
    localStorage.setItem(KEY, lang)
  } catch {
    /* ignore */
  }
}
