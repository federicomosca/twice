import type { NavSelection } from '../db/types'
import { navKey, pageExists } from './navLabel'

/** A page that was opened, and the one it was opened from. */
type Place = { page: NavSelection; from: Place | null }

export type NavHistory = {
  now: Place
  /** The pages seen before and after, the closest last: for the shortcuts Back and Forward. */
  past: Place[]
  ahead: Place[]
}

const same = (a: NavSelection, b: NavSelection) => navKey(a) === navKey(b)

export const startAt = (page: NavSelection): NavHistory => ({
  now: { page, from: null },
  past: [],
  ahead: [],
})

function goTo(history: NavHistory, place: Place): NavHistory {
  const { now, past } = history
  return same(now.page, place.page) ? history : { now: place, past: [...past, now], ahead: [] }
}

/** Open a page from the one on screen. One already on the way here is a return: what came after it is dropped. */
export function openFrom(history: NavHistory, page: NavSelection): NavHistory {
  let known: Place | null = history.now
  while (known && !same(known.page, page)) known = known.from
  return goTo(history, { page, from: known ? known.from : history.now })
}

/** Open a page from outside the one on screen: the sidebar, the search, a shortcut. */
export const openAlone = (history: NavHistory, page: NavSelection) =>
  goTo(history, { page, from: null })

export const replacePage = ({ now, past }: NavHistory, page: NavSelection): NavHistory => ({
  now: { page, from: now.from },
  past,
  ahead: [],
})

/** Where “Back to” leads: not to what was deleted since, nor to the page itself. */
export function origin({ now }: NavHistory): Place | null {
  let { from } = now
  while (from && (same(from.page, now.page) || !pageExists(from.page))) from = from.from
  return from
}

export const goBack = (history: NavHistory, fallback: NavSelection) =>
  goTo(history, origin(history) ?? { page: fallback, from: null })

/** The closest page to step to, in `past` or `ahead`. */
const closest = (places: Place[], now: Place) =>
  places.findLastIndex(({ page }) => !same(page, now.page) && pageExists(page))

export function stepBack(history: NavHistory): NavHistory {
  const { now, past, ahead } = history
  const i = closest(past, now)
  return i < 0 ? history : { now: past[i], past: past.slice(0, i), ahead: [...ahead, now] }
}

export function stepForward(history: NavHistory): NavHistory {
  const { now, past, ahead } = history
  const i = closest(ahead, now)
  return i < 0 ? history : { now: ahead[i], past: [...past, now], ahead: ahead.slice(0, i) }
}
