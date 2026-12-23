import { useEffect, useState } from 'react'
import { getItem, getTema } from '../db/queries'
import {
  entrySubject,
  getAnyRunningTimer,
  startTimer,
  stopTimer,
  timeEntryMs,
  type TimeEntry,
  type TimeSubject,
} from '../db/timeAndActivity'
import {
  clearTimerSession,
  loadTimerSession,
  markSessionPaused,
  markSessionRunning,
  type TimerSession,
} from '../lib/timerSession'
import { signalTimerActivity } from '../lib/idleTrackingNudge'
import { guardDraft } from '../lib/draftTimer'
import { syncTimerTaskbarOverlay } from '../lib/timerOverlay'
import { IconPause, IconTracking } from './KindIcons'
import { tr } from '../lib/i18n/tr'

type Props = {
  onOpenItem?: (itemId: string) => void
  onOpenTema?: (temaId: string) => void
  onChanged?: () => void
}

function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`
  return `${pad(m)}:${pad(s)}`
}

function resolveTitle(subject: TimeSubject): string {
  if (subject.kind === 'item') {
    return getItem(subject.id)?.title?.trim() || tr('Item')
  }
  return getTema(subject.id)?.title?.trim() || tr('Topic')
}

type ActiveState = {
  subject: TimeSubject
  running: TimeEntry | null
  session: TimerSession
  title: string
}

function readActive(): ActiveState | null {
  const running = getAnyRunningTimer()
  const subjectFromRunning = running ? entrySubject(running) : null
  if (running && subjectFromRunning) {
    const session = loadTimerSession()
    const accumulated =
      session &&
      session.kind === subjectFromRunning.kind &&
      session.id === subjectFromRunning.id
        ? session.accumulatedMs
        : 0
    return {
      subject: subjectFromRunning,
      running,
      session: {
        kind: subjectFromRunning.kind,
        id: subjectFromRunning.id,
        status: 'running',
        accumulatedMs: accumulated,
      },
      title: resolveTitle(subjectFromRunning),
    }
  }

  const session = loadTimerSession()
  if (!session || session.status !== 'paused') return null
  const subject: TimeSubject = { kind: session.kind, id: session.id }
  return {
    subject,
    running: null,
    session,
    title: resolveTitle(subject),
  }
}

/**
 * Compact active-timer strip for the Time dashboard — live elapsed,
 * Pause/Resume/Stop, and a link to the item or Tema being tracked.
 */
export function ActiveTimerBar({ onOpenItem, onOpenTema, onChanged }: Props) {
  const [active, setActive] = useState<ActiveState | null>(() => readActive())
  const [now, setNow] = useState(() => Date.now())

  const reload = () => {
    setActive(readActive())
    syncTimerTaskbarOverlay()
  }

  useEffect(() => {
    reload()
    // The shell timer (sidebar) can start / pause / stop the active timer.
    window.addEventListener('twice:timer-activity', reload)
    return () => window.removeEventListener('twice:timer-activity', reload)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!active?.running) return
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [active?.running?.id])

  if (!active) return null

  const paused = active.session.status === 'paused' && !active.running
  const liveMs = active.running ? timeEntryMs(active.running, now) : 0
  const elapsedMs = active.session.accumulatedMs + liveMs
  const elapsedLabel = formatElapsed(elapsedMs)
  const kindLabel = active.subject.kind === 'item' ? tr('Item') : tr('Topic')

  const notify = () => {
    onChanged?.()
  }

  const handlePause = () => {
    if (!active.running) return
    const segmentMs = timeEntryMs(active.running, Date.now())
    stopTimer(active.running.id)
    markSessionPaused(active.subject, active.session.accumulatedMs + segmentMs)
    reload()
    syncTimerTaskbarOverlay()
    signalTimerActivity()
    notify()
  }

  const handleResume = () =>
    guardDraft(() => {
      const entry = startTimer(active.subject)
      markSessionRunning(active.subject, active.session.accumulatedMs)
      setActive({
        subject: active.subject,
        running: entry,
        session: {
          kind: active.subject.kind,
          id: active.subject.id,
          status: 'running',
          accumulatedMs: active.session.accumulatedMs,
        },
        title: active.title,
      })
      setNow(Date.now())
      syncTimerTaskbarOverlay()
      signalTimerActivity()
      notify()
    })

  const handleStop = () => {
    if (active.running) stopTimer(active.running.id)
    clearTimerSession()
    setActive(null)
    syncTimerTaskbarOverlay()
    signalTimerActivity()
    notify()
  }

  const openSubject = () => {
    if (active.subject.kind === 'item') onOpenItem?.(active.subject.id)
    else onOpenTema?.(active.subject.id)
  }

  const rowClass = [
    'active-timer-bar',
    active.running ? 'running' : '',
    paused ? 'paused' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <section className={rowClass} aria-label={tr('Active timer')}>
      <div className="active-timer-main">
        <span className="active-timer-label">
          {paused ? tr('Paused') : tr('Recording')}
        </span>
        <span
          className={`timer-elapsed ${active.running ? 'live' : ''} ${paused ? 'paused' : ''}`}
          aria-live="polite"
          aria-atomic="true"
        >
          {elapsedLabel}
        </span>
        <button
          type="button"
          className="linkish active-timer-target"
          onClick={openSubject}
          title={tr('Open {0}', kindLabel)}
        >
          <span className="active-timer-kind muted">{kindLabel}</span>
          <span className="active-timer-title">{active.title}</span>
        </button>
      </div>
      <div className="timer-controls active-timer-controls">
        {active.running ? (
          <button
            type="button"
            className="ghost timer-toggle timer-on"
            onClick={handlePause}
            title={tr('Pause timer')}
          >
            <IconPause className="kind-icon" />{tr('Pause')}</button>
        ) : null}
        {paused ? (
          <button
            type="button"
            className="ghost timer-toggle timer-paused"
            onClick={handleResume}
            title={tr('Resume timer')}
          >
            <IconTracking className="kind-icon" />{tr('Resume')}</button>
        ) : null}
        <button
          type="button"
          className="ghost"
          onClick={handleStop}
          title={tr('Stop timer')}
        >{tr('Stop')}</button>
      </div>
    </section>
  )
}
