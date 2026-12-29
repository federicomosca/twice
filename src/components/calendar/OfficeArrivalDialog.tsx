import { tr } from '../../lib/i18n/tr'
import { useState } from 'react'
import {
  defaultOfficeArrival,
  normalizeOfficeArrivalInput,
} from '../../lib/officeArrival'
import { DurationFields } from '../time/DurationFields'
import { officeMinutesPref } from '../../lib/appPrefs'
import { Dialog } from '../dialogs/Dialog'

type Props = {
  /** Prefill; defaults to now − 5 minutes. */
  initialArrivedAt?: string
  /** Time until leaving saved for this day; defaults to the one in Settings. */
  initialMinutes?: number | null
  confirmLabel?: string
  title?: string
  onConfirm: (arrivedAt: string, leaveMinutes: number) => void
  onCancel: () => void
}

/** First-open / Calendar prompt for office arrival time. */
export function OfficeArrivalDialog({
  initialArrivedAt,
  initialMinutes,
  confirmLabel,
  title,
  onConfirm,
  onCancel,
}: Props) {
  const [value, setValue] = useState(() =>
    normalizeOfficeArrivalInput(initialArrivedAt ?? defaultOfficeArrival()).slice(0, 16),
  )
  const [minutes, setMinutes] = useState(
    () => initialMinutes ?? officeMinutesPref.load(),
  )

  const canSubmit = Boolean(normalizeOfficeArrivalInput(value)) && minutes > 0

  const submit = () => {
    const stored = normalizeOfficeArrivalInput(value)
    if (!stored || minutes <= 0) return
    onConfirm(stored, minutes)
  }

  return (
    <Dialog
      title={title ?? tr('Office arrival')}
      onClose={onCancel}
      onSubmit={submit}
      actions={
        <>
          <button type="button" className="ghost" onClick={onCancel}>
            {tr('Not now')}
          </button>
          <button type="submit" disabled={!canSubmit}>
            {confirmLabel ?? tr('Save')}
          </button>
        </>
      }
    >
      <label>
        <span>{tr('Arrival')}</span>
        <input
          autoFocus
          type="datetime-local"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <DurationFields minutes={minutes} onChange={setMinutes} />
    </Dialog>
  )
}
