import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { deleteOfficeDay, getOfficeDay, upsertOfficeArrival } from '../../db/officeDays'
import { formatCalendarDateTime } from '../../lib/calendarDates'
import type { OfficeMarker } from '../../lib/calendarMonth'
import { tr } from '../../lib/i18n/tr'
import { defaultOfficeArrival, expectedLeaveAt } from '../../lib/officeArrival'
import { OfficeArrivalDialog } from './OfficeArrivalDialog'

type Props = {
  day: string
  /** What the grid shows on this day: a leave can come from the day before. */
  markers: OfficeMarker[]
  /** The arrival was moved to another day. */
  onMoved: (day: string) => void
}

/** The office hours of a day. */
export function CalendarOffice({ day, markers, onMoved }: Props) {
  const { refresh } = useApp()
  const [editing, setEditing] = useState(false)
  const office = getOfficeDay(day)
  const leaveAt = office && expectedLeaveAt(office.arrived_at, office.leave_minutes ?? undefined)

  return (
    <div className="cal-office-panel">
      <div className="cal-office-row">
        <strong>{tr('Office')}</strong>
        <div className="cal-office-actions">
          <button type="button" className="ghost small" onClick={() => setEditing(true)}>
            {office ? tr('Edit arrival') : tr('Set arrival')}
          </button>
          {office ? (
            <button
              type="button"
              className="ghost small"
              onClick={() => {
                deleteOfficeDay(day)
                refresh()
              }}
            >{tr('Clear')}</button>
          ) : null}
        </div>
      </div>
      {office && leaveAt ? (
        <ul className="cal-office-detail">
          <li>
            <span className="cal-office-tag arrival">{tr('Arrival')}</span>
            <span>{formatCalendarDateTime(office.arrived_at)}</span>
          </li>
          <li>
            <span className="cal-office-tag leave">{tr('Expected leave')}</span>
            <span>{formatCalendarDateTime(leaveAt)}</span>
            {leaveAt.startsWith(day) ? null : (
              <span className="muted small">({leaveAt.slice(0, 10)})</span>
            )}
          </li>
        </ul>
      ) : markers.length > 0 ? (
        <ul className="cal-office-detail">
          {markers.map((m) => (
            <li key={m.officeDay}>
              <span className="cal-office-tag leave">{tr('Expected leave')}</span>
              <span>{formatCalendarDateTime(m.at)}</span>
              <span className="muted small">{tr('(from ')}{m.officeDay})</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">{tr('No office arrival for this day.')}</p>
      )}

      {editing ? (
        <OfficeArrivalDialog
          title={office ? tr('Edit office arrival') : tr('Set office arrival')}
          confirmLabel={tr('Save')}
          initialArrivedAt={office?.arrived_at ?? `${day}T${defaultOfficeArrival().slice(11)}`}
          initialMinutes={office?.leave_minutes}
          onCancel={() => setEditing(false)}
          onConfirm={(arrivedAt, leaveMinutes) => {
            const newDay = arrivedAt.slice(0, 10)
            upsertOfficeArrival(arrivedAt, leaveMinutes)
            if (office && newDay !== day) deleteOfficeDay(day)
            setEditing(false)
            onMoved(newDay)
            refresh()
          }}
        />
      ) : null}
    </div>
  )
}
