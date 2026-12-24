import { useEffect, useRef, useState } from 'react'
import {
  defaultOfficeArrival,
  normalizeOfficeArrivalInput,
  toOfficeDatetimeLocalValue,
} from '../lib/officeArrival'
import { useI18n } from '../hooks/useI18n'
import { loadOfficeMinutesPref } from '../lib/officeHoursPref'
import { DurationFields } from './DurationFields'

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
  const { t } = useI18n()
  const [value, setValue] = useState(() =>
    toOfficeDatetimeLocalValue(initialArrivedAt ?? defaultOfficeArrival()),
  )
  const [minutes, setMinutes] = useState(
    () => initialMinutes ?? loadOfficeMinutesPref(),
  )
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  const canSubmit = Boolean(normalizeOfficeArrivalInput(value)) && minutes > 0

  const submit = () => {
    const stored = normalizeOfficeArrivalInput(value)
    if (!stored || minutes <= 0) return
    onConfirm(stored, minutes)
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <form
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="office-arrival-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <h2 id="office-arrival-title">
          {title ?? t('officeArrival.title')}
        </h2>
        <label>
          <span>{t('officeArrival.arrival')}</span>
          <input
            ref={inputRef}
            type="datetime-local"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        <DurationFields minutes={minutes} onChange={setMinutes} />
        <div className="modal-actions">
          <button type="button" className="ghost" onClick={onCancel}>
            {t('officeArrival.notNow')}
          </button>
          <button type="submit" disabled={!canSubmit}>
            {confirmLabel ?? t('officeArrival.save')}
          </button>
        </div>
      </form>
    </div>
  )
}
