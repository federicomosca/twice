import { useEffect, useRef, useState } from 'react'
import {
  clampDueToParent,
  combineDue,
  dueTimePart,
  formatCalendarDateTime,
  normalizeCalendarDay,
  storedDueHasTime,
} from '../../lib/calendarDates'
import { IconClock } from '../common/KindIcons'
import { tr } from '../../lib/i18n/tr'

type Props = {
  startDate: string | null
  endDate: string | null
  dueAt: string | null
  /** Parent Topic due — item due cannot be later. */
  dueMax?: string | null
  onDueChange: (due_at: string | null) => void
  /** The Topic page puts the two read-only dates and the due date apart. */
  show?: 'dates' | 'due'
}

export function CalendarDateFields({
  startDate,
  endDate,
  dueAt,
  dueMax = null,
  onDueChange,
  show,
}: Props) {
  const maxDay = normalizeCalendarDay(dueMax) || undefined
  const focused = useRef(false)
  const [draftDay, setDraftDay] = useState(normalizeCalendarDay(dueAt) ?? '')
  const [withTime, setWithTime] = useState(storedDueHasTime(dueAt))
  const [draftTime, setDraftTime] = useState(dueTimePart(dueAt))

  useEffect(() => {
    if (focused.current) return
    setDraftDay(normalizeCalendarDay(dueAt) ?? '')
    setWithTime(storedDueHasTime(dueAt))
    setDraftTime(dueTimePart(dueAt))
  }, [dueAt])

  const commitDue = (day: string, time: string, includeTime: boolean) => {
    const next = clampDueToParent(combineDue(day || null, time, includeTime), dueMax)
    setDraftDay(normalizeCalendarDay(next) ?? '')
    setDraftTime(dueTimePart(next))
    if (next !== (dueAt || null)) onDueChange(next)
  }

  return (
    <>
      {show === 'due' ? null : (<>
      <div className="prop-row">
        <div className="prop-key">{tr('start')}</div>
        <div className="prop-val">
          <span className="muted">{formatCalendarDateTime(startDate) || '—'}</span>
        </div>
      </div>
      <div className="prop-row">
        <div className="prop-key">{tr('end')}</div>
        <div className="prop-val">
          <span className="muted">{formatCalendarDateTime(endDate) || '—'}</span>
        </div>
      </div>
      </>)}
      {show === 'dates' ? null : (
      <div className="prop-row topic-due-row">
        <div className="prop-key">{tr('due')}</div>
        <div className="prop-val">
          <input
            type="date"
            value={draftDay}
            max={maxDay}
            aria-label={tr('Due date')}
            onFocus={() => {
              focused.current = true
            }}
            onChange={(e) => {
              const day = e.target.value
              setDraftDay(day)
              // The picker's own Clear empties the field: the time goes with it.
              if (!day) {
                setWithTime(false)
                setDraftTime('00:00')
              }
              commitDue(day, draftTime, withTime)
            }}
            onBlur={() => {
              focused.current = false
              commitDue(draftDay, draftTime, withTime)
            }}
          />
          <button
            type="button"
            className={`due-time-toggle${withTime ? ' on' : ''}`}
            aria-pressed={withTime}
            aria-label={tr('Include due time')}
            title={withTime ? tr('Remove the time') : tr('Add a time')}
            onClick={() => {
              const next = !withTime
              setWithTime(next)
              if (draftDay) commitDue(draftDay, draftTime, next)
            }}
          >
            <IconClock className="kind-icon" />
          </button>
          {withTime ? (
            <input
              type="time"
              value={draftTime}
              aria-label={tr('Due time')}
              onFocus={() => {
                focused.current = true
              }}
              onChange={(e) => {
                const time = e.target.value
                setDraftTime(time)
                commitDue(draftDay, time, true)
              }}
              onBlur={() => {
                focused.current = false
                commitDue(draftDay, draftTime, true)
              }}
            />
          ) : null}
        </div>
      </div>
      )}
    </>
  )
}
