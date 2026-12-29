/** The month shown by the Calendar: its days, and what falls on each. */
import type { Item, ItemPriority, OfficeDay, Topic, Tree } from '../db/types'
import { calendarDaysOf } from './calendarDates'
import { formatLocalDay, monthAbbr } from './formatDate'
import { expectedLeaveAt } from './officeArrival'
import { compareDates, compareText } from './sort'
import { projectItems, treeProjects } from './tree'

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** A Topic or an Item with a start or an end. */
export type CalendarEntry = {
  id: string
  title: string
  /** One or two days: the start and the end. */
  days: string[]
  priority: ItemPriority
  projectName: string
  accountName: string
  accountColor: string
} & ({ kind: 'topic'; items: Item[] } | { kind: 'item'; status: Item['status'] })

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

/** Every dated Item, and Topic if the vault shows their dates, by end (or start) date. */
export function datedEntries(tree: Tree, withTopics: boolean): CalendarEntry[] {
  const out: (CalendarEntry & { sortDay: string })[] = []
  for (const { project, account } of treeProjects(tree)) {
    const common = (record: Item | Topic) => ({
      id: record.id,
      title: record.title,
      days: calendarDaysOf(record.start_date, record.due_at),
      sortDay: record.due_at ?? record.start_date ?? '',
      priority: record.priority,
      projectName: project.name,
      accountName: account?.name ?? '',
      accountColor: account?.color ?? '#5c6b7a',
    })
    for (const topic of withTopics ? project.topics : []) {
      out.push({ kind: 'topic', items: topic.items, ...common(topic) })
    }
    for (const { item } of projectItems(project)) {
      out.push({ kind: 'item', status: item.status, ...common(item) })
    }
  }
  return out
    .filter((entry) => entry.days.length > 0)
    .sort(
      (a, b) =>
        compareDates(a.sortDay, b.sortDay) ||
        compareText(b.kind, a.kind) ||
        compareText(a.title, b.title),
    )
}

function addTo<T>(map: Map<string, T[]>, day: string, value: T) {
  map.set(day, [...(map.get(day) ?? []), value])
}

export function entriesByDay(entries: CalendarEntry[]): Map<string, CalendarEntry[]> {
  const map = new Map<string, CalendarEntry[]>()
  for (const entry of entries) for (const day of entry.days) addTo(map, day, entry)
  return map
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
