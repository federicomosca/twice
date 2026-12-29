import type { CSSProperties } from 'react'
import { useApp } from '../../app/AppContext'
import type { CalendarEntry } from '../../lib/calendarMonth'
import { formatDate } from '../../lib/formatDate'
import { IconItem, IconTopic } from '../common/KindIcons'
import { TopicPriorityMark } from '../common/PriorityMark'
import { StatusMark } from '../common/StatusMark'

/** The Topics and Items below the grid, to open. */
export function CalendarEntryList({ entries }: { entries: CalendarEntry[] }) {
  const { open } = useApp()
  return (
    <ul className="moc-items flat cal-topic-list">
      {entries.map((entry) => (
        <li key={entry.id}>
          <button
            type="button"
            onClick={() => open({ kind: entry.kind, id: entry.id })}
            style={{ '--account-color': entry.accountColor } as CSSProperties}
          >
            <span
              className="cal-account-dot"
              style={{ background: entry.accountColor }}
              aria-hidden
            />
            {entry.kind === 'topic' ? (
              <>
                <IconTopic className="kind-icon" />
                <TopicPriorityMark priority={entry.priority} items={entry.items} />
              </>
            ) : (
              <>
                <IconItem className="kind-icon" status={entry.status} />
                <StatusMark status={entry.status} />
              </>
            )}
            <span className="timeline-bucket">
              <strong>{entry.title}</strong>
              <span className="muted small">
                {entry.days.map((day) => formatDate(day)).join(' – ')} · {entry.accountName} ·{' '}
                {entry.projectName}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
