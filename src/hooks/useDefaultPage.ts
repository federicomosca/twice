import { useCallback, useEffect, useState } from 'react'
import {
  loadDefaultPagePref,
  saveDefaultPagePref,
  type DefaultPageKind,
} from '../lib/defaultPagePref'

const EVENT = 'twice-default-page-change'

export function useDefaultPage(): {
  defaultPage: DefaultPageKind
  setDefaultPage: (page: DefaultPageKind) => void
} {
  const [defaultPage, setState] = useState<DefaultPageKind>(() =>
    typeof window === 'undefined' ? 'schematic' : loadDefaultPagePref(),
  )

  useEffect(() => {
    const onChange = () => setState(loadDefaultPagePref())
    window.addEventListener(EVENT, onChange)
    return () => window.removeEventListener(EVENT, onChange)
  }, [])

  const setDefaultPage = useCallback((page: DefaultPageKind) => {
    saveDefaultPagePref(page)
    setState(page)
    window.dispatchEvent(new Event(EVENT))
  }, [])

  return { defaultPage, setDefaultPage }
}
