/** The month shown by the Calendar: its days, and what falls on each. */
import type { Item, ItemPriority, OfficeDay, Topic, Tree } from '../db/types'
import { normalizeCalendarDay } from './calendarDates'
import { formatLocalDay, monthAbbr } from './formatDate'
import { expectedLeaveAt } from './officeArrival'
import { compareDates, compareText } from './sort'
import { projectItems, treeProjects } from './tree'

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** A Topic or an Item with a due date. */
export type CalendarEntry = {
  id: string
  title: string
  /** The day the work started, if it did before it was due. */
  start: string | null
  /** `YYYY-MM-DD` */
  due: string
  priority: ItemPriority
  projectName: string
  accountName: string
  accountColor: string
} & ({ kind: 'topic'; items: Item[] } | { kind: 'item'; item: Item })

export type OfficeMarker = {
  kind: 'arrival' | 'leave'
  /** The day of the arrival: one can leave after midnight. */
  officeDay: string
  at: string
}

/** The first day of the month `delta` months away from `month` (YYYY-MM…). */
export function monthStart(month: string, delta = 0): string {
  const [y, m] = month.split('-').map(Number)
  return formatLocalDay(new Date(y, m - 1 + delta, 1))
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return `${y} ${monthAbbr(m - 1)}`
}

/** Six weeks from the Monday on or before the first of the month. */
export function monthGrid(month: string): string[] {
  const [y, m] = month.split('-').map(Number)
  const weekday = (new Date(y, m - 1, 1).getDay() + 6) % 7
  return Array.from({ length: 42 }, (_, i) => formatLocalDay(new Date(y, m - 1, 1 - weekday + i)))
}

/** The Items with a due date, and the Topics if the vault shows theirs, the first due on top. */
export function dueEntries(tree: Tree, withTopics: boolean): CalendarEntry[] {
  const out: (CalendarEntry & { dueAt: string })[] = []
  for (const { project, account } of treeProjects(tree)) {
    const add = (record: Item | Topic, of: { kind: 'topic'; items: Item[] } | { kind: 'item'; item: Item }) => {
      const due = normalizeCalendarDay(record.due_at)
      if (!record.due_at || !due) return
      const start = normalizeCalendarDay(record.start_date)
      out.push({
        ...of,
        id: record.id,
        title: record.title,
        start: start && start <= due ? start : null,
        due,
        dueAt: record.due_at,
        priority: record.priority,
        projectName: project.name,
        accountName: account?.name ?? '',
        accountColor: account?.color ?? '#5c6b7a',
      })
    }
    for (const topic of withTopics ? project.topics : []) add(topic, { kind: 'topic', items: topic.items })
    for (const { item } of projectItems(project)) add(item, { kind: 'item', item })
  }
  return out.sort(
    (a, b) =>
      compareDates(a.dueAt, b.dueAt) || compareText(b.kind, a.kind) || compareText(a.title, b.title),
  )
}

/** What is due, or being worked on, from a day to another. */
export function entriesBetween(entries: CalendarEntry[], from: string, to: string): CalendarEntry[] {
  return entries.filter(({ start, due }) => (start ?? due) <= to && due >= from)
}

function addTo<T>(map: Map<string, T[]>, day: string, value: T) {
  map.set(day, [...(map.get(day) ?? []), value])
}

export function officeMarkersByDay(officeDays: OfficeDay[]): Map<string, OfficeMarker[]> {
  const map = new Map<string, OfficeMarker[]>()
  for (const { day, arrived_at, leave_minutes } of officeDays) {
    const leaveAt = expectedLeaveAt(arrived_at, leave_minutes ?? undefined)
    addTo(map, day, { kind: 'arrival', officeDay: day, at: arrived_at })
    addTo(map, leaveAt.slice(0, 10), { kind: 'leave', officeDay: day, at: leaveAt })
  }
  for (const markers of map.values()) markers.sort((a, b) => compareDates(a.at, b.at))
  return map
}
