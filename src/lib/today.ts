/** What is late or due soon, and how its days are written. */
import type { Item, Topic, Tree } from '../db/types'
import { languagePref } from './appPrefs'
import { normalizeCalendarDay } from './calendarDates'
import { WEEKDAYS } from './calendarMonth'
import { formatLocalDay, monthAbbr } from './formatDate'
import { tr } from './i18n/tr'
import { isOpenItemStatus } from './itemStatus'
import { compareDates, compareText } from './sort'
import { projectItems, treeProjects } from './tree'

/** An open Item, or a Topic with some, and the day it is due. */
export type DueEntry = {
  id: string
  title: string
  /** Missing if it is a Topic. */
  item?: Item
  /** `YYYY-MM-DD` */
  day: string
  /** Its account and its project. */
  place: string
  accountColor: string | undefined
}

/** `YYYY-MM-DD`, `n` days after another. */
export function daysAfter(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return formatLocalDay(new Date(y, m - 1, d + n))
}

export function daysBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / (24 * 60 * 60 * 1000)
}

/** Still open after the day it was due. */
export function isLate({ status, due_at }: Pick<Item, 'status' | 'due_at'>): boolean {
  const day = normalizeCalendarDay(due_at)
  return day !== null && day < formatLocalDay() && isOpenItemStatus(status)
}

/** What is due up to a day, the late ones first. */
export function listDue(tree: Tree, until: string, withTopics: boolean): DueEntry[] {
  const due: DueEntry[] = []
  for (const { project, account } of treeProjects(tree)) {
    const add = ({ id, title, due_at }: Item | Topic, item?: Item) => {
      const day = normalizeCalendarDay(due_at)
      if (!day || day > until) return
      const place = [account?.name, project.name].filter(Boolean).join(' · ')
      due.push({ id, title, item, day, place, accountColor: account?.color })
    }
    for (const topic of withTopics ? project.topics : []) {
      if (topic.items.some((item) => isOpenItemStatus(item.status))) add(topic)
    }
    for (const { item } of projectItems(project)) {
      if (isOpenItemStatus(item.status)) add(item, item)
    }
  }
  return due.sort((a, b) => compareDates(a.day, b.day) || compareText(a.title, b.title))
}

/** `14 dec` */
export function shortDay(day: string): string {
  return `${Number(day.slice(8))} ${monthAbbr(Number(day.slice(5, 7)) - 1)}`
}

/** How far a due date is: `due today`, `3 days left`, `1 day late`. */
export function timeLeft(due: string, today: string): string {
  const days = daysBetween(today, due)
  if (days === 0) return tr('due today')
  if (days === 1) return tr('due tomorrow')
  if (days === -1) return tr('1 day late')
  return days > 0 ? tr('{0} days left', days) : tr('{0} days late', -days)
}

/** `Yesterday`, `Today`, `Tomorrow`, `Thu 31` in the next days, else `14 dec`. */
export function nearDay(day: string, today: string): string {
  if (day === daysAfter(today, -1)) return tr('Yesterday')
  if (day === today) return tr('Today')
  if (day === daysAfter(today, 1)) return tr('Tomorrow')
  if (day < today || day > daysAfter(today, 7)) return shortDay(day)
  const [y, m, d] = day.split('-').map(Number)
  return `${tr(WEEKDAYS[(new Date(y, m - 1, d).getDay() + 6) % 7])} ${d}`
}

/** `Tuesday 29 December` */
export function longDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  const text = new Date(y, m - 1, d)
    .toLocaleDateString(languagePref.load() === 'it' ? 'it' : 'en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
    .replace(',', '')
  return text[0].toUpperCase() + text.slice(1)
}
