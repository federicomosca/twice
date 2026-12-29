/**
 * The timer. There is one at a time: on an Item or a Topic, or free, to be given
 * to an Item when it is saved. A running one on an Item or Topic is an open row
 * of `time_entries`; pausing closes that row, and the time so far is kept here to
 * go on counting from it. A free one exists only here until it is saved.
 */
import { getItem } from '../db/items'
import {
  createTimeEntry,
  deleteTimeEntry,
  entrySubject,
  getAnyRunningTimer,
  startTimer,
  stopTimer,
  timeEntryMs,
  type TimeSubject,
} from '../db/timeAndActivity'
import { getTema } from '../db/topics'
import { nowIso, storedTimeMs, toStoredIso } from './formatDate'
import { jsonPref, pref, withDefaults } from './pref'
import { getActiveWorkspaceId } from './workspaces'

export type Timer = { running: boolean; elapsedMs: number } & (
  | { kind: 'free'; itemId: string | null }
  | { kind: 'linked'; subject: TimeSubject }
)

export const sameSubject = (a: TimeSubject, b: TimeSubject) => a.kind === b.kind && a.id === b.id

/** The linked timer as last seen: where it is, and the time before this stretch. */
type Session = TimeSubject & { status: 'running' | 'paused'; accumulatedMs: number }

const sessionPref = pref<Session | null>(
  'twice.timerSession.v1',
  (stored) => {
    const saved = stored ? (JSON.parse(stored) as Session | null) : null
    return saved?.id && Number.isFinite(saved.accumulatedMs) ? saved : null
  },
  JSON.stringify,
)

type FreeTimer = {
  /** First start; empty when there is no free timer. */
  startedAt: string
  /** Before the last start. */
  accumulatedMs: number
  /** Last start; null while paused. */
  runningSince: string | null
  /** Item chosen while tracking (optional): saving then asks nothing. */
  itemId: string | null
}

const NO_FREE_TIMER: FreeTimer = { startedAt: '', accumulatedMs: 0, runningSince: null, itemId: null }

const freePref = () =>
  jsonPref<FreeTimer>(`twice.draftTimer.v1.${getActiveWorkspaceId()}`, (stored) =>
    withDefaults(NO_FREE_TIMER, stored),
  )

const freeElapsed = (free: FreeTimer, now: number) =>
  free.accumulatedMs + (free.runningSince ? Math.max(0, now - storedTimeMs(free.runningSince)) : 0)

/** The timer as it is now; null when there is none. */
export function currentTimer(now = Date.now()): Timer | null {
  const session = sessionPref.load()
  const entry = getAnyRunningTimer()
  const subject = entry && entrySubject(entry)
  if (subject) {
    const before = session && sameSubject(session, subject) ? session.accumulatedMs : 0
    return { kind: 'linked', running: true, subject, elapsedMs: before + timeEntryMs(entry, now) }
  }
  const free = freePref().load()
  if (free.startedAt) {
    return {
      kind: 'free',
      running: free.runningSince !== null,
      elapsedMs: freeElapsed(free, now),
      itemId: free.itemId,
    }
  }
  if (session?.status !== 'paused') return null
  const { kind, id, accumulatedMs } = session
  return { kind: 'linked', running: false, subject: { kind, id }, elapsedMs: accumulatedMs }
}

/** What “Go to timer” opens: the Item or Topic of the timer, if it still exists. */
export function timerTarget(): TimeSubject | 'free-without-item' | null {
  const timer = currentTimer()
  if (!timer) return null
  if (timer.kind === 'free' && !timer.itemId) return 'free-without-item'
  const on: TimeSubject =
    timer.kind === 'free' ? { kind: 'item', id: timer.itemId! } : timer.subject
  return (on.kind === 'item' ? getItem(on.id) : getTema(on.id)) ? on : null
}

/* ---------- Changes ---------- */

const listeners = new Set<() => void>()

/** Called at each start, pause, stop… Returns how to stop. */
export function onTimerChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function changed(): void {
  for (const listener of listeners) listener()
}

function setSession(subject: TimeSubject, status: Session['status'], accumulatedMs: number): void {
  sessionPref.save({ kind: subject.kind, id: subject.id, status, accumulatedMs })
}

function setFree(free: FreeTimer): void {
  freePref().save(free)
}

/** Close the open record, if any. */
function closeEntry(): void {
  const entry = getAnyRunningTimer()
  if (entry) stopTimer(entry.id)
}

export function startOn(subject: TimeSubject): void {
  startTimer(subject)
  setSession(subject, 'running', 0)
  changed()
}

export function startFree(): void {
  closeEntry()
  sessionPref.save(null)
  const now = nowIso()
  setFree({ ...NO_FREE_TIMER, startedAt: now, runningSince: now })
  changed()
}

export function pauseTimer(): void {
  const timer = currentTimer()
  if (!timer?.running) return
  if (timer.kind === 'free') {
    setFree({ ...freePref().load(), accumulatedMs: timer.elapsedMs, runningSince: null })
  } else {
    closeEntry()
    setSession(timer.subject, 'paused', timer.elapsedMs)
  }
  changed()
}

export function resumeTimer(): void {
  const timer = currentTimer()
  if (!timer || timer.running) return
  if (timer.kind === 'free') {
    setFree({ ...freePref().load(), runningSince: nowIso() })
  } else {
    startTimer(timer.subject)
    setSession(timer.subject, 'running', timer.elapsedMs)
  }
  changed()
}

/** The time of a linked timer is already in its records: this only ends it. */
export function stopLinked(): void {
  closeEntry()
  sessionPref.save(null)
  changed()
}

/** Give the free timer an Item, still counting. */
export function assignFree(itemId: string): void {
  setFree({ ...freePref().load(), itemId })
  changed()
}

/** Turn the free timer into one record of an Item. False when it cannot be saved. */
export function saveFreeOn(itemId: string): boolean {
  const free = freePref().load()
  const end = storedTimeMs(free.startedAt) + freeElapsed(free, Date.now())
  const saved = createTimeEntry(
    { kind: 'item', id: itemId },
    { started_at: free.startedAt, ended_at: toStoredIso(new Date(end)) },
  )
  if (!saved) return false
  setFree(NO_FREE_TIMER)
  changed()
  return true
}

/** Forget the free timer, or the record being tracked. */
export function discardTimer(): void {
  if (currentTimer()?.kind === 'free') {
    setFree(NO_FREE_TIMER)
  } else {
    const entry = getAnyRunningTimer()
    if (entry) deleteTimeEntry(entry.id)
    sessionPref.save(null)
  }
  changed()
}

/* ---------- A timer is about to start while a free one is open ---------- */

let askAboutFree: ((proceed: () => void) => void) | null = null

/** Who asks to save or discard the free timer: the sidebar. Returns how to stop. */
export function onFreeTimerInTheWay(ask: (proceed: () => void) => void): () => void {
  askAboutFree = ask
  return () => {
    askAboutFree = null
  }
}

/** Run `proceed` now, or once an open free timer is saved or discarded. */
export function withoutFreeTimer(proceed: () => void): void {
  if (askAboutFree && currentTimer()?.kind === 'free') askAboutFree(proceed)
  else proceed()
}
