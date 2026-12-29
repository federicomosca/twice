import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from '../../app/AppContext'
import { getItem } from '../../db/items'
import {
  createTimeEntry,
  deleteTimeEntry,
  timeEntryMs,
  updateTimeEntry,
  type TimeEntry,
  type TimeSubject,
} from '../../db/timeAndActivity'
import { getTopic } from '../../db/topics'
import { formatElapsed } from '../../lib/duration'
import { formatDateTime, fromDatetimeLocalValue, nowIso, toDatetimeLocalValue, toStoredIso } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { ConfirmDialog } from '../dialogs/ConfirmDialog'
import { IconTrash } from '../common/KindIcons'

const HOUR = 60 * 60 * 1000

type Props = {
  subject: TimeSubject
  entries: TimeEntry[]
  /** Opened to add an entry: a click outside then closes it. */
  adding: boolean
  /** The section of the page the panel belongs to. */
  beside: RefObject<HTMLElement | null>
  onAdded: () => void
  onClose: () => void
}

/** The tracked time of an Item or a Topic, in a panel beside the page. */
export function TimeLog({ subject, entries, adding, beside, onAdded, onClose }: Props) {
  const { refresh } = useApp()
  const panel = useRef<HTMLDivElement>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<TimeEntry | null>(null)
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set())
  useBeside(panel, beside)

  useEffect(() => {
    // Escape belongs to the confirmation while one is asked.
    if (deleting) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    const onDown = (e: PointerEvent) => {
      if (adding && !panel.current?.contains(e.target as Element)) onClose()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  })

  const row = (entry: TimeEntry) => (
    <li key={entry.id} className={editingId === entry.id ? 'editing' : undefined}>
      {editingId === entry.id ? (
        <EntryForm
          subject={subject}
          entry={entry}
          onSaved={() => setEditingId(null)}
          onCancel={() => setEditingId(null)}
        />
      ) : (
        <>
          <div className="timer-history-main">
            <span className="muted">{span(entry)}</span>
            <span className="timer-history-duration">
              {entry.ended_at ? formatElapsed(timeEntryMs(entry)) : 'running'}
            </span>
          </div>
          <div className="timer-history-actions">
            <button
              type="button"
              className="ghost tiny-label"
              onClick={() => setEditingId(entry.id)}
              disabled={adding}
            >{tr('Edit')}</button>
            <button
              type="button"
              className="ghost tiny-label danger"
              onClick={() => setDeleting(entry)}
              disabled={adding}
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

  const toggle = (id: string) => {
    const next = new Set(opened)
    if (!next.delete(id)) next.add(id)
    setOpened(next)
  }

  return (
    <>
      {createPortal(
        <div ref={panel} className="timer-popup" role="dialog" aria-label={tr('Time tracker')}>
          <div className="props-head">
            <span>{tr('Time tracker')}</span>
          </div>
          <ul className="timer-history">
            {adding ? (
              <li className="editing">
                <EntryForm subject={subject} onSaved={onAdded} onCancel={onClose} />
              </li>
            ) : null}
            {subject.kind === 'item'
              ? entries.map(row)
              : groupByItem(entries).map((group) => {
                  const open =
                    opened.has(group.id) ||
                    group.entries.some((e) => !e.ended_at || e.id === editingId)
                  return (
                    <li key={group.id} className="timer-group">
                      <button
                        type="button"
                        className="timer-group-head"
                        aria-expanded={open}
                        onClick={() => toggle(group.id)}
                      >
                        <span className="timer-group-caret" aria-hidden>
                          {open ? '▾' : '▸'}
                        </span>
                        <span className="timer-group-title">
                          {group.id
                            ? (getItem(group.id)?.title ?? tr('Item'))
                            : (getTopic(subject.id)?.title ?? tr('Topic'))}
                        </span>
                        <span className="timer-history-duration">
                          {formatElapsed(group.entries.reduce((ms, e) => ms + timeEntryMs(e), 0))}
                        </span>
                      </button>
                      {open ? (
                        <ul className="timer-group-entries">{group.entries.map(row)}</ul>
                      ) : null}
                    </li>
                  )
                })}
          </ul>
        </div>,
        document.body,
      )}
      {deleting ? (
        <ConfirmDialog
          title={tr('Delete time entry?')}
          message={tr('Remove the record from {0}{1}?', span(deleting), deleting.ended_at ? '' : tr(' (running)'))}
          confirmLabel={tr('Delete')}
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            deleteTimeEntry(deleting.id)
            setDeleting(null)
            refresh()
          }}
        />
      ) : null}
    </>
  )
}

/** “start → end”, or only the start while it is running. */
function span(entry: TimeEntry): string {
  return [entry.started_at, entry.ended_at].filter(Boolean).map(formatDateTime).join(' → ')
}

/** The entries of a Topic (the latest first) by Item; its own have no id. */
function groupByItem(entries: TimeEntry[]): { id: string; entries: TimeEntry[] }[] {
  const groups = new Map<string, TimeEntry[]>()
  for (const entry of entries) {
    const id = entry.item_id ?? ''
    groups.set(id, [...(groups.get(id) ?? []), entry])
  }
  return [...groups].map(([id, list]) => ({ id, entries: list }))
}

/** Keep the panel at the side of the page, wherever the sidebar leaves it. */
function useBeside(panel: RefObject<HTMLElement | null>, section: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const popup = panel.current
    const pane = section.current?.closest('.pane')
    if (!popup || !pane) return
    const place = () => {
      const left = pane.getBoundingClientRect().right + 32
      const last = document.documentElement.clientWidth - popup.offsetWidth - 16
      popup.style.left = `${Math.max(8, Math.min(left, last))}px`
    }
    place()
    const resized = new ResizeObserver(() => requestAnimationFrame(place))
    resized.observe(popup)
    resized.observe(pane)
    if (pane.parentElement) resized.observe(pane.parentElement)
    window.addEventListener('resize', place)
    return () => {
      resized.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [panel, section])
}

/** Start and end of an entry; without one, a new entry of the last hour. */
function EntryForm({
  subject,
  entry,
  onSaved,
  onCancel,
}: {
  subject: TimeSubject
  entry?: TimeEntry
  onSaved: () => void
  onCancel: () => void
}) {
  const { refresh } = useApp()
  const [start, setStart] = useState(() =>
    toDatetimeLocalValue(entry?.started_at ?? toStoredIso(new Date(Date.now() - HOUR))),
  )
  const [end, setEnd] = useState(() => toDatetimeLocalValue(entry ? entry.ended_at : nowIso()))
  const [error, setError] = useState<string | null>(null)

  const save = () => {
    const started_at = fromDatetimeLocalValue(start)
    const ended_at = end.trim() ? fromDatetimeLocalValue(end) : null
    if (!started_at) return setError(tr('Start is required'))
    if (end.trim() && !ended_at) return setError(tr('End datetime is invalid'))
    // Only the entry being tracked has no end.
    if (!entry && !ended_at) return setError(tr('End is required'))
    const saved = entry
      ? updateTimeEntry(entry.id, { started_at, ended_at })
      : createTimeEntry(subject, { started_at, ended_at: ended_at! })
    if (!saved) return setError(tr('End must be after start'))
    onSaved()
    refresh()
  }

  const field = (label: string, value: string, onChange: (value: string) => void) => (
    <label>
      <span>{label}</span>
      <input
        type="datetime-local"
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          setError(null)
        }}
      />
    </label>
  )

  return (
    <div className="timer-edit">
      {field(tr('Start'), start, setStart)}
      {field(tr('End'), end, setEnd)}
      {error ? <p className="timer-edit-error">{error}</p> : null}
      <div className="timer-edit-actions">
        <button type="button" className="ghost" onClick={onCancel}>{tr('Cancel')}</button>
        <button type="button" onClick={save}>{tr('Save')}</button>
      </div>
    </div>
  )
}
