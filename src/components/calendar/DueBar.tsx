import type { CalendarEntry } from '../../lib/calendarMonth'
import { formatDate, formatLocalDay } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { topicStatus } from '../../lib/itemStatus'
import { daysBetween, shortDay, timeLeft } from '../../lib/today'

/**
 * From the start of the work to the day it is due: the bar is full up to today.
 * Its colour says how near that day is, not the status.
 */
export function DueBar({ entry }: { entry: CalendarEntry }) {
  const { start, due } = entry
  const today = formatLocalDay()
  const status = entry.kind === 'item' ? entry.item.status : topicStatus(entry.items)
  const closed =
    status === 'suspended' ? tr('suspended') : status?.startsWith('done') ? tr('done') : null
  const late = !closed && due < today
  const gone = start ? (daysBetween(start, today) + 1) / (daysBetween(start, due) + 1) : 0
  const full = late ? 1 : Math.min(1, Math.max(0, gone))
  return (
    <span
      className={`due-bar${closed ? ' closed' : late ? ' late' : daysBetween(today, due) <= 1 ? ' near' : ''}`}
      title={start ? `${formatDate(start)} – ${formatDate(due)}` : formatDate(due)}
    >
      <span>{start && start < due ? shortDay(start) : ''}</span>
      <span className="due-bar-left">{closed ?? timeLeft(due, today)}</span>
      <span className="due-bar-day">{shortDay(due)}</span>
      <span className="due-bar-line">
        <span style={{ width: `${full * 100}%` }} />
      </span>
    </span>
  )
}
