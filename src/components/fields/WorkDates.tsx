/** The dates of a Topic or an Item: start and end follow the work, the due date is chosen. */
import { useEffect, useRef, useState } from 'react'
import {
  clampDueToParent,
  dueTimePart,
  formatCalendarDateTime,
  normalizeCalendarDay,
  storedDueHasTime,
} from '../../lib/calendarDates'
import { tr } from '../../lib/i18n/tr'
import { IconClock } from '../common/KindIcons'

export function StartEndDates({ start, end }: { start: string | null; end: string | null }) {
  const row = (name: string, date: string | null) => (
    <div className="prop-row">
      <div className="prop-key">{name}</div>
      <div className="prop-val">
        <span className="muted">{formatCalendarDateTime(date) || '—'}</span>
      </div>
    </div>
  )
  return (
    <div className="topic-dates">
      {row(tr('start'), start)}
      {row(tr('end'), end)}
    </div>
  )
}

type DueStripProps = {
  due: string | null
  /** The due date of the Topic: an Item cannot be due later. */
  max?: string | null
  onChange: (due: string | null) => void
}

export function DueStrip({ due, max = null, onChange }: DueStripProps) {
  const [day, setDay] = useState(normalizeCalendarDay(due) ?? '')
  const [time, setTime] = useState(dueTimePart(due))
  const [withTime, setWithTime] = useState(storedDueHasTime(due))
  /** A field being typed in is not overwritten. */
  const focused = useRef(false)

  useEffect(() => {
    if (focused.current) return
    setDay(normalizeCalendarDay(due) ?? '')
    setTime(dueTimePart(due))
    setWithTime(storedDueHasTime(due))
  }, [due])

  const save = (nextDay: string, nextTime: string, includeTime: boolean) => {
    const next = clampDueToParent(includeTime ? `${nextDay}T${nextTime}` : nextDay, max)
    setDay(normalizeCalendarDay(next) ?? '')
    setTime(dueTimePart(next))
    if (next !== (due || null)) onChange(next)
  }
  const whileFocused = {
    onFocus: () => {
      focused.current = true
    },
    onBlur: () => {
      focused.current = false
      save(day, time, withTime)
    },
  }

  return (
    <section className="state-strip date-strip" aria-label={tr('Due date')}>
      <div className="prop-key">{tr('due')}</div>
      <div className="prop-val">
        <input
          type="date"
          value={day}
          // Without a limit the field takes years of six digits.
          max={normalizeCalendarDay(max) || '9999-12-31'}
          aria-label={tr('Due date')}
          {...whileFocused}
          onChange={(e) => {
            const next = e.target.value
            // The picker's own Clear empties the field: the time goes with it.
            if (!next) setWithTime(false)
            save(next, time, withTime)
          }}
        />
        <button
          type="button"
          className={`due-time-toggle${withTime ? ' on' : ''}`}
          aria-pressed={withTime}
          aria-label={tr('Include due time')}
          title={withTime ? tr('Remove the time') : tr('Add a time')}
          onClick={() => {
            setWithTime(!withTime)
            if (day) save(day, time, !withTime)
          }}
        >
          <IconClock className="kind-icon" />
        </button>
        {withTime ? (
          <input
            type="time"
            value={time}
            aria-label={tr('Due time')}
            {...whileFocused}
            onChange={(e) => save(day, e.target.value, true)}
          />
        ) : null}
      </div>
    </section>
  )
}
