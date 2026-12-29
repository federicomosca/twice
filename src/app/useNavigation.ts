import { useMemo, useState } from 'react'
import type { NavSelection } from '../db/types'
import { navKey } from '../lib/navLabel'

type History = {
  page: NavSelection
  /** The pages Back returns to, the closest last. */
  past: NavSelection[]
  /** The pages left with Back, for Forward. */
  ahead: NavSelection[]
}

/** The page on screen and the ones around it. `onMove` is called at each change. */
export function useNavigation(start: NavSelection, onMove: () => void) {
  const [history, setHistory] = useState<History>({ page: start, past: [], ahead: [] })

  const moves = useMemo(() => {
    const move = (next: (now: History) => History) => {
      onMove()
      setHistory(next)
    }
    return {
      open: (page: NavSelection) =>
        move((now) =>
          navKey(now.page) === navKey(page)
            ? now
            : { page, past: [...now.past, now.page], ahead: [] },
        ),
      replace: (page: NavSelection) => move((now) => ({ ...now, page, ahead: [] })),
      back: (fallback?: NavSelection) =>
        move((now) => {
          const page = now.past.at(-1)
          if (page) {
            return { page, past: now.past.slice(0, -1), ahead: [...now.ahead, now.page] }
          }
          return fallback ? { ...now, page: fallback, ahead: [] } : now
        }),
      forward: () =>
        move((now) => {
          const page = now.ahead.at(-1)
          return page
            ? { page, past: [...now.past, now.page], ahead: now.ahead.slice(0, -1) }
            : now
        }),
    }
  }, [onMove])

  return { page: history.page, previous: history.past.at(-1) ?? null, ...moves }
}
