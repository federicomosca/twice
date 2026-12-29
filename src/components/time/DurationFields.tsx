import { tr } from '../../lib/i18n/tr'

type Props = {
  minutes: number
  onChange: (minutes: number) => void
}

const clamp = (n: number, max: number) =>
  Math.min(max, Math.max(0, Math.trunc(n) || 0))

/** “Time until leaving” as two spinners, hours and minutes. */
export function DurationFields({ minutes, onChange }: Props) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return (
    <fieldset className="duration-fields">
      <legend>{tr('Time until leaving')}</legend>
      <label>
        <input
          type="number"
          min={0}
          max={23}
          value={hours}
          onChange={(e) => onChange(clamp(Number(e.target.value), 23) * 60 + rest)}
        />
        <span>{tr('Hours')}</span>
      </label>
      <label>
        <input
          type="number"
          min={0}
          max={59}
          step={5}
          value={rest}
          onChange={(e) => onChange(hours * 60 + clamp(Number(e.target.value), 59))}
        />
        <span>{tr('Minutes')}</span>
      </label>
    </fieldset>
  )
}
