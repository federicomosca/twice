import { useCallback, useEffect, useState } from 'react'
import type { BoolPref } from '../lib/boolPref'

/** Reactive boolean setting; every hook using the same pref stays in sync. */
export function useBoolPref(pref: BoolPref): [boolean, (on: boolean) => void] {
  const [value, setValue] = useState(pref.load)

  useEffect(() => {
    const onChange = () => setValue(pref.load())
    window.addEventListener(pref.event, onChange)
    return () => window.removeEventListener(pref.event, onChange)
  }, [pref])

  const set = useCallback(
    (on: boolean) => {
      pref.save(on)
      setValue(on)
      window.dispatchEvent(new Event(pref.event))
    },
    [pref],
  )

  return [value, set]
}
