import { useEffect, useState } from 'react'
import {
  createTimeEntry,
  deleteTimeEntry,
  getRunningTimer,
  listTimeEntriesFor,
  startTimer,
  stopTimer,
  timeEntryMs,
  updateTimeEntry,
  type TimeEntry,
  type TimeSubject,
} from '../db/timeAndActivity'
import {
  beginRunningSession,
  clearTimerSession,
  getPausedSessionFor,
  loadTimerSession,
  markSessionPaused,
  markSessionRunning,
  type TimerSession,
} from '../lib/timerSession'
import { signalTimerActivity } from '../lib/idleTrackingNudge'
import { guardDraft } from '../lib/draftTimer'
import { syncTimerTaskbarOverlay } from '../lib/timerOverlay'
import { useI18n } from '../hooks/useI18n'
import {
  formatDateTime,
  fromDatetimeLocalValue,
  toDatetimeLocalValue,
} from '../lib/formatDate'
import { getItem, getTema } from '../db/queries'
import { useBoolPref } from '../hooks/useBoolPref'
import { timeLogOpenPref } from '../lib/sidebarCollapsedPref'
import { ConfirmDialog } from './ConfirmDialog'
import { IconPause, IconTracking, IconTrash } from './KindIcons'

type TimeGroup = {
  key: string
  title: string
  entries: TimeEntry[]
  totalMs: number
  /** Latest started_at in the group (groups sort by recent activity). */
  latest: string
}

const TEMA_GROUP_KEY = '__tema__'

type Props = {
  subject: TimeSubject
  onTimeChanged?: () => void
}

function parseEntryMs(iso: string): number {
  const withZ = /Z$|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`
  const t = Date.parse(withZ)
  return Number.isFinite(t) ? t : Date.now()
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

export function TimeTracker({ subject, onTimeChanged }: Props) {
  const { t } = useI18n()
  const [logOpen, setLogOpen] = useBoolPref(timeLogOpenPref)
  const [running, setRunning] = useState<TimeEntry | null>(null)
  const [session, setSession] = useState<TimerSession | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [history, setHistory] = useState<TimeEntry[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editStart, setEditStart] = useState('')
  const [editEnd, setEditEnd] = useState('')
  const [editError, setEditError] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<TimeEntry | null>(null)
  const isAdding = editingId === 'new'
  const paused = Boolean(session?.status === 'paused' && !running)
  const active = Boolean(running) || paused

  const reloadTimers = () => {
    const open = getRunningTimer(subject)
    setRunning(open)
    setHistory(listTimeEntriesFor(subject))
    if (open) {
      const existing = loadTimerSession()
      const accumulated =
        existing &&
        existing.kind === subject.kind &&
        existing.id === subject.id
          ? existing.accumulatedMs
          : 0
      setSession(markSessionRunning(subject, accumulated))
    } else {
      const pausedSession = getPausedSessionFor(subject)
      setSession(pausedSession)
    }
    syncTimerTaskbarOverlay()
  }

  useEffect(() => {
    setEditingId(null)
    setPendingDelete(null)
    setEditError(null)
    reloadTimers()
  }, [subject.kind, subject.id])

  // The shell timer (sidebar) can start / pause / stop this subject's timer.
  useEffect(() => {
    const onActivity = () => reloadTimers()
    window.addEventListener('twice:timer-activity', onActivity)
    return () => window.removeEventListener('twice:timer-activity', onActivity)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject.kind, subject.id])

  useEffect(() => {
    if (!running) return
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [running])

  const notifyTimeChanged = () => {
    onTimeChanged?.()
  }

  const handleStart = () =>
    guardDraft(() => {
      const entry = startTimer(subject)
      setRunning(entry)
      setSession(beginRunningSession(subject))
      setNow(Date.now())
      setHistory(listTimeEntriesFor(subject))
      syncTimerTaskbarOverlay()
      signalTimerActivity()
      notifyTimeChanged()
    })

  const handlePause = () => {
    if (!running) return
    const segmentMs = timeEntryMs(running, Date.now())
    stopTimer(running.id)
    const base = session?.accumulatedMs ?? 0
    const next = markSessionPaused(subject, base + segmentMs)
    setRunning(null)
    setSession(next)
    setHistory(listTimeEntriesFor(subject))
    syncTimerTaskbarOverlay()
    signalTimerActivity()
    notifyTimeChanged()
  }

  const handleResume = () =>
    guardDraft(() => {
      const accumulated = session?.accumulatedMs ?? 0
      const entry = startTimer(subject)
      setRunning(entry)
      setSession(markSessionRunning(subject, accumulated))
      setNow(Date.now())
      setHistory(listTimeEntriesFor(subject))
      syncTimerTaskbarOverlay()
      signalTimerActivity()
      notifyTimeChanged()
    })

  const handleStop = () => {
    if (running) stopTimer(running.id)
    clearTimerSession()
    setRunning(null)
    setSession(null)
    setHistory(listTimeEntriesFor(subject))
    syncTimerTaskbarOverlay()
    signalTimerActivity()
    notifyTimeChanged()
  }

  const beginEdit = (entry: TimeEntry) => {
    setEditingId(entry.id)
    setEditStart(toDatetimeLocalValue(entry.started_at))
    setEditEnd(entry.ended_at ? toDatetimeLocalValue(entry.ended_at) : '')
    setEditError(null)
  }

  const beginAdd = () => {
    const end = new Date()
    const start = new Date(end.getTime() - 60 * 60 * 1000)
    const toLocal = (d: Date) => {
      const yyyy = d.getFullYear()
      const mm = String(d.getMonth() + 1).padStart(2, '0')
      const dd = String(d.getDate()).padStart(2, '0')
      const hh = String(d.getHours()).padStart(2, '0')
      const min = String(d.getMinutes()).padStart(2, '0')
      return `${yyyy}-${mm}-${dd}T${hh}:${min}`
    }
    setEditingId('new')
    setEditStart(toLocal(start))
    setEditEnd(toLocal(end))
    setEditError(null)
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditError(null)
  }

  const saveEdit = (entryId: string) => {
    const started_at = fromDatetimeLocalValue(editStart)
    if (!started_at) {
      setEditError('Start is required')
      return
    }
    if (entryId === 'new') {
      const ended_at = fromDatetimeLocalValue(editEnd)
      if (!ended_at) {
        setEditError('End is required')
        return
      }
      const created = createTimeEntry(subject, { started_at, ended_at })
      if (!created) {
        setEditError('End must be after start')
        return
      }
    } else {
      const ended_at = editEnd.trim()
        ? fromDatetimeLocalValue(editEnd)
        : null
      if (editEnd.trim() && !ended_at) {
        setEditError('End datetime is invalid')
        return
      }
      const updated = updateTimeEntry(entryId, { started_at, ended_at })
      if (!updated) {
        setEditError('End must be after start')
        return
      }
    }
    setEditingId(null)
    setEditError(null)
    reloadTimers()
    notifyTimeChanged()
  }

  const renderEditForm = (saveId: string) => (
    <div className="timer-edit">
      <label>
        <span>Start</span>
        <input
          type="datetime-local"
          value={editStart}
          onChange={(e) => {
            setEditStart(e.target.value)
            setEditError(null)
          }}
        />
      </label>
      <label>
        <span>End</span>
        <input
          type="datetime-local"
          value={editEnd}
          onChange={(e) => {
            setEditEnd(e.target.value)
            setEditError(null)
          }}
        />
      </label>
      {editError ? <p className="timer-edit-error">{editError}</p> : null}
      <div className="timer-edit-actions">
        <button type="button" className="ghost" onClick={cancelEdit}>
          Cancel
        </button>
        <button type="button" onClick={() => saveEdit(saveId)}>
          Save
        </button>
      </div>
    </div>
  )

  const confirmDeleteEntry = () => {
    if (!pendingDelete) return
    const id = pendingDelete.id
    deleteTimeEntry(id)
    if (editingId === id) setEditingId(null)
    setPendingDelete(null)
    reloadTimers()
    notifyTimeChanged()
  }

  const accumulated = session?.accumulatedMs ?? 0
  const liveMs = running ? now - parseEntryMs(running.started_at) : 0
  const elapsedMs = accumulated + liveMs
  const elapsedLabel = active ? formatElapsed(elapsedMs) : '00:00'
  const rowClass = [
    'timer-row',
    running ? 'running' : '',
    paused ? 'paused' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    setOpenGroups(new Set())
  }, [subject.kind, subject.id])

  // Tema page: group entries by item (no item → the Tema itself).
  const groups: TimeGroup[] | null = (() => {
    if (subject.kind !== 'tema') return null
    const byKey = new Map<string, TimeGroup>()
    for (const entry of history) {
      const key = entry.item_id ?? TEMA_GROUP_KEY
      let group = byKey.get(key)
      if (!group) {
        const title = entry.item_id
          ? (getItem(entry.item_id)?.title ?? 'Item')
          : (getTema(subject.id)?.title ?? 'Topic')
        group = { key, title, entries: [], totalMs: 0, latest: '' }
        byKey.set(key, group)
      }
      group.entries.push(entry)
      group.totalMs += timeEntryMs(entry, now)
      if (entry.started_at > group.latest) group.latest = entry.started_at
    }
    return [...byKey.values()].sort((a, b) =>
      b.latest.localeCompare(a.latest),
    )
  })()

  const isGroupOpen = (group: TimeGroup) =>
    openGroups.has(group.key) ||
    group.entries.some((e) => e.ended_at == null || e.id === editingId)

  const toggleGroup = (key: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const renderEntry = (entry: TimeEntry) => {
            const start = parseEntryMs(entry.started_at)
            const end = entry.ended_at ? parseEntryMs(entry.ended_at) : null
            const durationLabel = end
              ? formatElapsed(end - start)
              : 'running'
            const isEditing = editingId === entry.id
            return (
              <li key={entry.id} className={isEditing ? 'editing' : undefined}>
                {isEditing ? (
                  renderEditForm(entry.id)
                ) : (
                  <>
                    <div className="timer-history-main">
                      <span className="muted">
                        {formatDateTime(entry.started_at)}
                        {entry.ended_at
                          ? ` → ${formatDateTime(entry.ended_at)}`
                          : ''}
                      </span>
                      <span className="timer-history-duration">
                        {durationLabel}
                      </span>
                    </div>
                    <div className="timer-history-actions">
                      <button
                        type="button"
                        className="ghost tiny-label"
                        onClick={() => beginEdit(entry)}
                        disabled={isAdding}
                      >
                        Edit
                      </button>
                        <button
                          type="button"
                          className="ghost tiny-label danger"
                          onClick={() => setPendingDelete(entry)}
                          disabled={isAdding}
                          title="Delete"
                          aria-label="Delete"
                        >
                          <IconTrash className="kind-icon" />
                        </button>
                    </div>
                  </>
                )}
              </li>
            )
  }

  return (
    <section className="timer-section" aria-label={t('timeTracker.title')}>
      <div className="props-head">
        <span>{t('timeTracker.title')}</span>
        {history.length > 0 ? (
          <button
            type="button"
            className="timer-log-toggle"
            onClick={() => setLogOpen(!logOpen)}
            aria-expanded={logOpen}
          >
            {logOpen ? 'Hide' : 'Show'} log ({history.length})
          </button>
        ) : null}
      </div>
      <div className={rowClass}>
        <span
          className={`timer-glyph ${running ? 'on' : ''} ${paused ? 'paused' : ''}`}
          aria-hidden
        >
          {paused ? (
            <IconPause className="timer-icon" />
          ) : (
            <IconTracking className="timer-icon" />
          )}
        </span>
        <span
          className={`timer-elapsed ${running ? 'live' : ''} ${paused ? 'paused' : ''}`}
          aria-live="polite"
          aria-atomic="true"
        >
          {elapsedLabel}
        </span>
        {paused ? <span className="timer-status-label">Paused</span> : null}
        <div className="timer-controls">
          {!active ? (
            <button
              type="button"
              className="ghost timer-toggle"
              onClick={handleStart}
              title="Start timer"
            >
              <IconTracking className="kind-icon" />
              Start
            </button>
          ) : null}
          {running ? (
            <button
              type="button"
              className="ghost timer-toggle timer-on"
              onClick={handlePause}
              title="Pause timer"
            >
              <IconPause className="kind-icon" />
              Pause
            </button>
          ) : null}
          {paused ? (
            <button
              type="button"
              className="ghost timer-toggle timer-paused"
              onClick={handleResume}
              title="Resume timer"
            >
              <IconTracking className="kind-icon" />
              Resume
            </button>
          ) : null}
          {active ? (
            <button
              type="button"
              className="ghost"
              onClick={handleStop}
              title="Stop timer"
            >
              Stop
            </button>
          ) : null}
          <button
            type="button"
            className="ghost"
            onClick={beginAdd}
            disabled={isAdding}
            title="Add a past time entry"
          >
            Add entry
          </button>
        </div>
      </div>
      {(history.length > 0 || isAdding) && (logOpen || isAdding) && (
        <ul className="timer-history">
          {isAdding ? (
            <li key="new" className="editing">
              {renderEditForm('new')}
            </li>
          ) : null}
          {groups
            ? groups.map((group) => {
                const open = isGroupOpen(group)
                return (
                  <li key={group.key} className="timer-group">
                    <button
                      type="button"
                      className="timer-group-head"
                      aria-expanded={open}
                      onClick={() => toggleGroup(group.key)}
                    >
                      <span className="timer-group-caret" aria-hidden>
                        {open ? '▾' : '▸'}
                      </span>
                      <span className="timer-group-title">{group.title}</span>
                      <span className="muted small">
                        {group.entries.length}
                      </span>
                      <span className="timer-history-duration">
                        {formatElapsed(group.totalMs)}
                      </span>
                    </button>
                    {open ? (
                      <ul className="timer-group-entries">
                        {group.entries.map(renderEntry)}
                      </ul>
                    ) : null}
                  </li>
                )
              })
            : history.map(renderEntry)}
        </ul>
      )}
      {pendingDelete ? (
        <ConfirmDialog
          title="Delete time entry?"
          message={`Remove the record from ${formatDateTime(pendingDelete.started_at)}${
            pendingDelete.ended_at
              ? ` → ${formatDateTime(pendingDelete.ended_at)}`
              : ' (running)'
          }?`}
          confirmLabel="Delete"
          onCancel={() => setPendingDelete(null)}
          onConfirm={confirmDeleteEntry}
        />
      ) : null}
    </section>
  )
}
