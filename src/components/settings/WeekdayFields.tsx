import { WEEKDAYS } from '../../lib/calendarMonth'
import { tr } from '../../lib/i18n/tr'

type Props = {
  /** 0 = Monday, in order. */
  days: number[]
  onChange: (days: number[]) => void
}

/** The days of the week, each one on or off. */
export function WeekdayFields({ days, onChange }: Props) {
  const toggle = (day: number) =>
    onChange(days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort())
  return (
    <fieldset className="weekday-fields">
      <legend>{tr('Days to ask')}</legend>
      <div className="settings-chips">
        {WEEKDAYS.map((name, day) => (
          <button
            key={name}
            type="button"
            aria-pressed={days.includes(day)}
            className={`chip${days.includes(day) ? ' on' : ''}`}
            onClick={() => toggle(day)}
          >
            {tr(name)}
          </button>
        ))}
      </div>
      {days.length === 0 ? (
        <p className="muted small">{tr('No day chosen: TWICE will not ask.')}</p>
      ) : null}
    </fieldset>
  )
}
