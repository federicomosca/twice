import type { TimeSubject, TimeSubjectKind } from '../db/timeAndActivity'

const STORAGE_KEY = 'twice.timerSession.v1'

export type TimerSessionStatus = 'running' | 'paused'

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

export function loadTimerSession(): TimerSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<TimerSession>
    if (
      (parsed.kind !== 'item' && parsed.kind !== 'tema') ||
      typeof parsed.id !== 'string' ||
      !parsed.id ||
      (parsed.status !== 'running' && parsed.status !== 'paused') ||
      typeof parsed.accumulatedMs !== 'number' ||
      !Number.isFinite(parsed.accumulatedMs)
    ) {
      return null
    }
    return {
      kind: parsed.kind,
      id: parsed.id,
      status: parsed.status,
      accumulatedMs: Math.max(0, parsed.accumulatedMs),
    }
  } catch {
    return null
  }
}

export function saveTimerSession(session: TimerSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(STORAGE_KEY)
      return
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  } catch {
    /* ignore quota / private mode */
  }
}

export function clearTimerSession(): void {
  saveTimerSession(null)
}

export function getPausedSessionFor(subject: TimeSubject): TimerSession | null {
  const session = loadTimerSession()
  if (!session || session.status !== 'paused') return null
  return sameSubject(session, subject) ? session : null
}

export function beginRunningSession(subject: TimeSubject): TimerSession {
  const session: TimerSession = {
    kind: subject.kind,
    id: subject.id,
    status: 'running',
    accumulatedMs: 0,
  }
  saveTimerSession(session)
  return session
}

export function markSessionRunning(
  subject: TimeSubject,
  accumulatedMs: number,
): TimerSession {
  const session: TimerSession = {
    kind: subject.kind,
    id: subject.id,
    status: 'running',
    accumulatedMs: Math.max(0, accumulatedMs),
  }
  saveTimerSession(session)
  return session
}

export function markSessionPaused(
  subject: TimeSubject,
  accumulatedMs: number,
): TimerSession {
  const session: TimerSession = {
    kind: subject.kind,
    id: subject.id,
    status: 'paused',
    accumulatedMs: Math.max(0, accumulatedMs),
  }
  saveTimerSession(session)
  return session
}
