import type { TimeSubject, TimeSubjectKind } from '../db/timeAndActivity'
import { pref } from './pref'

type TimerSessionStatus = 'running' | 'paused'

export type TimerSession = {
  kind: TimeSubjectKind
  id: string
  status: TimerSessionStatus
  /** Closed segments in the current Start→Stop session (excludes open running entry). */
  accumulatedMs: number
}

function sameSubject(a: TimerSession, b: TimeSubject): boolean {
  return a.kind === b.kind && a.id === b.id
}

const sessionPref = pref<TimerSession | null>(
  'twice.timerSession.v1',
  (stored) => {
    const saved = stored ? (JSON.parse(stored) as TimerSession | null) : null
    if (!saved?.id || !Number.isFinite(saved.accumulatedMs)) return null
    return saved
  },
  JSON.stringify,
)

export const loadTimerSession = sessionPref.load

export function clearTimerSession(): void {
  sessionPref.save(null)
}

export function getPausedSessionFor(subject: TimeSubject): TimerSession | null {
  const session = loadTimerSession()
  if (!session || session.status !== 'paused') return null
  return sameSubject(session, subject) ? session : null
}

function saveSession(
  { kind, id }: TimeSubject,
  status: TimerSessionStatus,
  accumulatedMs: number,
): TimerSession {
  const session = { kind, id, status, accumulatedMs: Math.max(0, accumulatedMs) }
  sessionPref.save(session)
  return session
}

export const beginRunningSession = (subject: TimeSubject) => saveSession(subject, 'running', 0)

export const markSessionRunning = (subject: TimeSubject, accumulatedMs: number) =>
  saveSession(subject, 'running', accumulatedMs)

export const markSessionPaused = (subject: TimeSubject, accumulatedMs: number) =>
  saveSession(subject, 'paused', accumulatedMs)
