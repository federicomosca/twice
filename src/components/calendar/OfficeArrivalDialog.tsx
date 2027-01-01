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
  /** Adds “Skip for today”: only where the app asks on its own. */
  onSkipToday?: () => void
}

/** First-open / Calendar prompt for office arrival time. */
export function OfficeArrivalDialog({
  initialArrivedAt,
  initialMinutes,
  confirmLabel,
  title,
  onConfirm,
  onCancel,
  onSkipToday,
}: Props) {
  const [value, setValue] = useState(() =>
    normalizeOfficeArrivalInput(initialArrivedAt ?? defaultOfficeArrival()).slice(0, 16),
  )
  const [minutes, setMinutes] = useState(
    () => initialMinutes ?? officeMinutesPref.load(),
  )

  const arrivedAt = normalizeOfficeArrivalInput(value)
  const canConfirm = Boolean(arrivedAt) && minutes > 0

  return (
    <Dialog
      title={title ?? tr('Office arrival')}
      onClose={onCancel}
      canConfirm={canConfirm}
      onSubmit={() => onConfirm(arrivedAt, minutes)}
      actions={
        <>
          {onSkipToday ? (
            <button type="button" className="ghost modal-action-start" onClick={onSkipToday}>{tr('Skip for today')}</button>
          ) : null}
          <button type="button" className="ghost" onClick={onCancel}>{tr('Not now')}</button>
          <button type="submit" disabled={!canConfirm}>{confirmLabel ?? tr('Save')}</button>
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
