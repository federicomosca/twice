import { useMemo, useState } from 'react'
import type { NavSelection } from '../db/types'
import * as nav from '../lib/navHistory'

/** The page on screen and the ones around it. `onMove` is called at each change. */
export function useNavigation(start: NavSelection, onMove: () => void) {
  const [history, setHistory] = useState(() => nav.startAt(start))

  const moves = useMemo(() => {
    const move = (next: (history: nav.NavHistory) => nav.NavHistory) => {
      onMove()
      setHistory(next)
    }
    return {
      open: (page: NavSelection) => move((history) => nav.openFrom(history, page)),
      openAlone: (page: NavSelection) => move((history) => nav.openAlone(history, page)),
      replace: (page: NavSelection) => move((history) => nav.replacePage(history, page)),
      back: (fallback: NavSelection) => move((history) => nav.goBack(history, fallback)),
      stepBack: () => move(nav.stepBack),
      stepForward: () => move(nav.stepForward),
    }
  }, [onMove])

  return { page: history.now.page, previous: nav.origin(history)?.page ?? null, ...moves }
}
