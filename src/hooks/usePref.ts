import { useEffect, useState } from 'react'
import type { Pref } from '../lib/pref'

/** A choice of the user and how to change it, always up to date. */
export function usePref<T>(pref: Pref<T>): [T, (value: T) => void] {
  const [value, setValue] = useState(pref.load)
  useEffect(() => pref.subscribe(() => setValue(pref.load())), [pref])
  return [value, pref.save]
}
