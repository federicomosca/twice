import type { CSSProperties } from 'react'
import type { CalendarEntry, OfficeMarker } from '../../lib/calendarMonth'
import { formatDate } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { IconItem } from '../common/KindIcons'
import { TopicPriorityMark } from '../common/PriorityMark'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** More than these in a day become “+3”. */
const SHOWN_PER_DAY = 3

type Props = {
  month: string
  days: string[]
  today: string
  selectedDay: string | null
  entries: Map<string, CalendarEntry[]>
  office: Map<string, OfficeMarker[]>
  onSelect: (day: string) => void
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
          const markers = props.office.get(day) ?? []
          const className = [
            'cal-cell',
            day.startsWith(props.month) ? '' : 'muted-cell',
            day === props.today ? 'is-today' : '',
            day === props.selectedDay ? 'active' : '',
            entries.length ? 'has-topics' : '',
            markers.length ? 'has-office' : '',
          ]
          return (
            <button
              key={day}
              type="button"
              role="gridcell"
              className={className.filter(Boolean).join(' ')}
              onClick={() => props.onSelect(day)}
              aria-label={dayLabel(day, entries.length, markers)}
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
              {entries.length > 0 ? <DayEntries entries={entries} /> : null}
              {entries.length + markers.length === 0 ? <span className="cal-cell-empty" /> : null}
            </button>
          )
        })}
      </div>
    </>
  )
}

function dayLabel(day: string, dated: number, markers: OfficeMarker[]): string {
  if (dated + markers.length === 0) return formatDate(day)
  const office = markers.length ? tr(', office {0}', markers.map((m) => m.kind).join(' ')) : ''
  return tr('{0}, {1} dated{2}', formatDate(day), dated, office)
}

function DayEntries({ entries }: { entries: CalendarEntry[] }) {
  return (
    <ul className="cal-cell-topics">
      {entries.slice(0, SHOWN_PER_DAY).map((entry) => (
        <li
          key={entry.id}
          style={{ '--account-color': entry.accountColor } as CSSProperties}
          title={`${entry.title} · ${entry.accountName}`}
        >
          <span className="cal-dot" aria-hidden />
          {entry.kind === 'topic' ? (
            <TopicPriorityMark priority={entry.priority} items={entry.items} />
          ) : (
            <IconItem className="kind-icon" status={entry.status} />
          )}
          <span className="cal-cell-title">{entry.title}</span>
        </li>
      ))}
      {entries.length > SHOWN_PER_DAY ? (
        <li className="cal-more muted small">+{entries.length - SHOWN_PER_DAY}</li>
      ) : null}
    </ul>
  )
}
