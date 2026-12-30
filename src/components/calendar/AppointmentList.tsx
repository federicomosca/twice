import { type CSSProperties, useState } from 'react'
import type { ShownAppointment } from '../../db/appointments'
import { type Occurrence, timeRange } from '../../lib/appointments'
import { IconClock } from '../common/KindIcons'
import { AppointmentDialog } from './AppointmentDialog'

/** The appointments of a day, to open. */
export function AppointmentList({ occurrences }: { occurrences: Occurrence<ShownAppointment>[] }) {
  const [opened, setOpened] = useState<Occurrence | null>(null)
  return (
    <ul className="moc-items flat cal-topic-list">
      {occurrences.map((occurrence) => {
        const { id, title, notes, projectName, accountColor } = occurrence.appointment
        return (
          <li key={id}>
            <button
              type="button"
              onClick={() => setOpened(occurrence)}
              style={accountColor ? ({ '--account-color': accountColor } as CSSProperties) : undefined}
            >
              <IconClock className="kind-icon cal-clock" />
              <span className="timeline-bucket">
                <strong>{title}</strong>
                <span className="muted small one-line">
                  {[projectName, notes.split('\n')[0]].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className="cal-time">{timeRange(occurrence.appointment)}</span>
            </button>
          </li>
        )
      })}
      {opened ? <AppointmentDialog occurrence={opened} onClose={() => setOpened(null)} /> : null}
    </ul>
  )
}
