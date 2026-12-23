import { useCallback, useEffect, useState } from 'react'
import {
  getLanguage,
  LANGUAGE_CHANGE_EVENT,
  setLanguage,
  t as translateKey,
  type MessageKey,
} from '../lib/i18n'
import type { AppLanguage } from '../lib/languagePref'

/** Reactive UI language + `t()` helper. */
export function useI18n(): {
  lang: AppLanguage
  setLang: (lang: AppLanguage) => void
  t: (key: MessageKey) => string
} {
  const [lang, setLangState] = useState<AppLanguage>(() =>
    typeof window === 'undefined' ? 'en' : getLanguage(),
  )

  useEffect(() => {
    const onChange = () => setLangState(getLanguage())
    window.addEventListener(LANGUAGE_CHANGE_EVENT, onChange)
    return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, onChange)
  }, [])

  const setLang = useCallback((next: AppLanguage) => {
    setLanguage(next)
    setLangState(next)
  }, [])

  const t = useCallback(
    (key: MessageKey) => translateKey(key, lang),
    [lang],
  )

  return { lang, setLang, t }
}
