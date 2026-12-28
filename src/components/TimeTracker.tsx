import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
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
import { tr } from '../lib/i18n/tr'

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
  /** Show the log in a panel on the right, not under the counter. */
  logPopup?: boolean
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

export function TimeTracker({ subject, onTimeChanged, logPopup }: Props) {
  const { t } = useI18n()
  const [logPinned, setLogPinned] = useBoolPref(timeLogOpenPref)
  // A panel over the page does not stay open from one Topic to the next.
  const [popupOpen, setPopupOpen] = useState(false)
  const logOpen = logPopup ? popupOpen : logPinned
  const setLogOpen = logPopup ? setPopupOpen : setLogPinned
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
    setPopupOpen(false)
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
      setEditError(tr('Start is required'))
      return
    }
    if (entryId === 'new') {
      const ended_at = fromDatetimeLocalValue(editEnd)
      if (!ended_at) {
        setEditError(tr('End is required'))
        return
      }
      const created = createTimeEntry(subject, { started_at, ended_at })
      if (!created) {
        setEditError(tr('End must be after start'))
        return
      }
    } else {
      const ended_at = editEnd.trim()
        ? fromDatetimeLocalValue(editEnd)
        : null
      if (editEnd.trim() && !ended_at) {
        setEditError(tr('End datetime is invalid'))
        return
      }
      const updated = updateTimeEntry(entryId, { started_at, ended_at })
      if (!updated) {
        setEditError(tr('End must be after start'))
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
        <span>{tr('Start')}</span>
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
        <span>{tr('End')}</span>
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
        <button type="button" className="ghost" onClick={cancelEdit}>{tr('Cancel')}</button>
        <button type="button" onClick={() => saveEdit(saveId)}>{tr('Save')}</button>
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
          ? (getItem(entry.item_id)?.title ?? tr('Item'))
          : (getTema(subject.id)?.title ?? tr('Topic'))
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
                      >{tr('Edit')}</button>
                        <button
                          type="button"
                          className="ghost tiny-label danger"
                          onClick={() => setPendingDelete(entry)}
                          disabled={isAdding}
                          title={tr('Delete')}
                          aria-label={tr('Delete')}
                        >
                          <IconTrash className="kind-icon" />
                        </button>
                    </div>
                  </>
                )}
              </li>
            )
  }

  const showLog = (history.length > 0 || isAdding) && (logOpen || isAdding)
  const closePopup = () => {
    setPopupOpen(false)
    cancelEdit()
  }

  useEffect(() => {
    // Escape belongs to the confirmation while one is asked.
    if (!logPopup || !showLog || pendingDelete) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePopup()
    }
    // A click outside closes the panel that Add entry opened, not the log.
    const onDown = (e: PointerEvent) => {
      const at = e.target as Element
      if (!popupOpen && !popupRef.current?.contains(at)) closePopup()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  })

  // The panel stays by the frame of the page, wherever the sidebar leaves it.
  const sectionRef = useRef<HTMLElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const popup = popupRef.current
    const pane = sectionRef.current?.closest('.pane')
    if (!popup || !pane) return
    const place = () => {
      const beside = pane.getBoundingClientRect().right + 32
      const widest = document.documentElement.clientWidth - popup.offsetWidth - 16
      popup.style.left = `${Math.max(8, Math.min(beside, widest))}px`
    }
    place()
    const resized = new ResizeObserver(() => requestAnimationFrame(place))
    resized.observe(pane)
    if (pane.parentElement) resized.observe(pane.parentElement)
    window.addEventListener('resize', place)
    return () => {
      resized.disconnect()
      window.removeEventListener('resize', place)
    }
  })

  const logList = (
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
  )

  return (
    <section ref={sectionRef} className="timer-section" aria-label={t('timeTracker.title')}>
      <div className="props-head">
        <span>{t('timeTracker.title')}</span>
        {history.length > 0 ? (
          <button
            type="button"
            className="timer-log-toggle"
            onClick={() => setLogOpen(!logOpen)}
            aria-expanded={logOpen}
          >
            {logOpen ? tr('Hide') : tr('Show')}{tr(' log')}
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
        {paused ? <span className="timer-status-label">{tr('Paused')}</span> : null}
        <div className="timer-controls">
          {!active ? (
            <button
              type="button"
              className="ghost timer-toggle"
              onClick={handleStart}
              title={tr('Start timer')}
            >
              <IconTracking className="kind-icon" />{tr('Start')}</button>
          ) : null}
          {running ? (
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
          {active ? (
            <button
              type="button"
              className="ghost"
              onClick={handleStop}
              title={tr('Stop timer')}
            >{tr('Stop')}</button>
          ) : null}
          {/* On a Topic, a past entry is added only while no timer is on. */}
          {subject.kind === 'tema' && active ? null : (
            <button
              type="button"
              className="ghost"
              onClick={beginAdd}
              disabled={isAdding}
              title={tr('Add a past time entry')}
            >{tr('Add entry')}</button>
          )}
        </div>
      </div>
      {!showLog ? null : logPopup ? (
        createPortal(
          <div ref={popupRef} className="timer-popup" role="dialog" aria-label={t('timeTracker.title')}>
            <div className="props-head">
              <span>{t('timeTracker.title')}</span>
            </div>
            {logList}
          </div>,
          document.body,
        )
      ) : (
        logList
      )}
      {pendingDelete ? (
        <ConfirmDialog
          title={tr('Delete time entry?')}
          message={tr('Remove the record from {0}{1}?', formatDateTime(pendingDelete.started_at), pendingDelete.ended_at
              ? ` → ${formatDateTime(pendingDelete.ended_at)}`
              : tr(' (running)'))}
          confirmLabel={tr('Delete')}
          onCancel={() => setPendingDelete(null)}
          onConfirm={confirmDeleteEntry}
        />
      ) : null}
    </section>
  )
}
