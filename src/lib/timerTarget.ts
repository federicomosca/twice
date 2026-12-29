import { getItem } from '../db/items'
import { getTema } from '../db/topics'
import {
  entrySubject,
  getAnyRunningTimer,
  type TimeSubject,
} from '../db/timeAndActivity'
import { loadDraft } from './draftTimer'
import { loadTimerSession } from './timerSession'

/**
 * Where “Go to timer” leads. Same priority as the sidebar timer: running, then
 * free timer, then paused.
 */
export type TimerTarget = TimeSubject | 'free-without-item' | null

function existing(subject: TimeSubject): TimeSubject | null {
  const found =
    subject.kind === 'item' ? getItem(subject.id) : getTema(subject.id)
  return found ? subject : null
}

export function timerTarget(): TimerTarget {
  const entry = getAnyRunningTimer()
  const running = entry ? entrySubject(entry) : null
  if (running) return existing(running)
  const draft = loadDraft()
  if (draft) {
    const item = draft.itemId
      ? existing({ kind: 'item', id: draft.itemId })
      : null
    return item ?? 'free-without-item'
  }
  const session = loadTimerSession()
  if (session?.status !== 'paused') return null
  return existing({ kind: session.kind, id: session.id })
}
