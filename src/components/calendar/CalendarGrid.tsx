import type { CSSProperties } from 'react'
import type { ShownAppointment } from '../../db/appointments'
import type { Occurrence } from '../../lib/appointments'
import { WEEKDAYS, type CalendarEntry, type OfficeMarker } from '../../lib/calendarMonth'
import { formatDate } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { IconClock, IconPlus } from '../common/KindIcons'
import { TopicPriorityMark } from '../common/PriorityMark'
import { ItemIcon } from '../common/StatusMark'

/** More than these in a day become “+3”. */
const SHOWN_PER_DAY = 3

type Props = {
  month: string
  days: string[]
  today: string
  selectedDay: string | null
  entries: Map<string, CalendarEntry[]>
  appointments: Map<string, Occurrence<ShownAppointment>[]>
  office: Map<string, OfficeMarker[]>
  onSelect: (day: string) => void
  /** The “+” of a day. */
  onAdd: (day: string) => void
}

export function CalendarGrid(props: Props) {
  return (
    <>
      <div className="cal-grid-head" aria-hidden>
        {WEEKDAYS.map((d) => (
          <span key={d} className="cal-grid-head-cell">
            {tr(d)}
          </span>
        ))}
      </div>
      <div className="cal-grid" role="grid" aria-label={tr('Calendar')}>
        {props.days.map((day) => {
          const entries = props.entries.get(day) ?? []
          const appointments = props.appointments.get(day) ?? []
          const markers = props.office.get(day) ?? []
          const className = [
            'cal-cell',
            day.startsWith(props.month) ? '' : 'muted-cell',
            day === props.today ? 'is-today' : '',
            day === props.selectedDay ? 'active' : '',
            entries.length + appointments.length ? 'has-topics' : '',
            markers.length ? 'has-office' : '',
          ]
          return (
            <div key={day} className="cal-day" role="gridcell">
              <button
                type="button"
                className={className.filter(Boolean).join(' ')}
                onClick={() => props.onSelect(day)}
                aria-label={dayLabel(day, entries.length, appointments.length, markers)}
              >
                <span className="cal-cell-day">{Number(day.slice(8))}</span>
                {markers.length > 0 ? (
                  <ul className="cal-cell-office">
                    {markers.map((m) => (
                      <li key={`${m.kind}-${m.officeDay}`}>
                        <span className={`cal-office-tag ${m.kind}`}>
                          {m.kind === 'arrival' ? tr('In') : tr('Out')} {m.at.slice(11, 16)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {entries.length + appointments.length > 0 ? (
                  <DayEntries appointments={appointments} entries={entries} />
                ) : null}
                {entries.length + appointments.length + markers.length === 0 ? <span /> : null}
              </button>
              <button
                type="button"
                className="cal-add"
                title={tr('New appointment')}
                aria-label={tr('New appointment on {0}', formatDate(day))}
                onClick={() => props.onAdd(day)}
              >
                <IconPlus className="kind-icon" />
              </button>
            </div>
          )
        })}
      </div>
    </>
  )
}

function dayLabel(day: string, due: number, appointments: number, markers: OfficeMarker[]): string {
  if (due + appointments + markers.length === 0) return formatDate(day)
  const also = appointments ? tr(', appointments: {0}', appointments) : ''
  const office = markers.length ? tr(', office {0}', markers.map((m) => m.kind).join(' ')) : ''
  return tr('{0}, {1} due{2}', formatDate(day), due, also + office)
}

type DayEntriesProps = { appointments: Occurrence<ShownAppointment>[]; entries: CalendarEntry[] }

function DayEntries({ appointments, entries }: DayEntriesProps) {
  const more = appointments.length + entries.length - SHOWN_PER_DAY
  return (
    <ul className="cal-cell-topics">
      {appointments.slice(0, SHOWN_PER_DAY).map(({ appointment: { id, title, start_time, projectName, accountColor } }) => (
        <li
          key={id}
          style={accountColor ? ({ '--account-color': accountColor } as CSSProperties) : undefined}
          title={[start_time, title, projectName].filter(Boolean).join(' · ')}
        >
          <IconClock className="cal-clock" />
          {start_time ? <strong>{start_time}</strong> : null}
          <span className="one-line">{title}</span>
        </li>
      ))}
      {entries.slice(0, Math.max(0, SHOWN_PER_DAY - appointments.length)).map((entry) => (
        <li
          key={entry.id}
          style={{ '--account-color': entry.accountColor } as CSSProperties}
          title={`${entry.title} · ${entry.accountName}`}
        >
          <span className="cal-dot" aria-hidden />
          {entry.kind === 'topic' ? (
            <TopicPriorityMark priority={entry.priority} items={entry.items} />
          ) : (
            <ItemIcon item={entry.item} />
          )}
          <span className="one-line">{entry.title}</span>
        </li>
      ))}
      {more > 0 ? (
        <li className="cal-more muted small">+{more}</li>
      ) : null}
    </ul>
  )
}
