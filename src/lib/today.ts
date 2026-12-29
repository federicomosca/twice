/** What Home shows of the work: what is due soon, and how its days are written. */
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
  kind: 'topic' | 'item'
  id: string
  title: string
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

/** What is due up to a day, the late ones first. */
export function listDue(tree: Tree, until: string, withTopics: boolean): DueEntry[] {
  const due: DueEntry[] = []
  for (const { project, account } of treeProjects(tree)) {
    const add = (kind: DueEntry['kind'], { id, title, due_at }: Item | Topic) => {
      const day = normalizeCalendarDay(due_at)
      if (!day || day > until) return
      const place = [account?.name, project.name].filter(Boolean).join(' · ')
      due.push({ kind, id, title, day, place, accountColor: account?.color })
    }
    for (const topic of withTopics ? project.topics : []) {
      if (topic.items.some((item) => isOpenItemStatus(item.status))) add('topic', topic)
    }
    for (const { item } of projectItems(project)) {
      if (isOpenItemStatus(item.status)) add('item', item)
    }
  }
  return due.sort((a, b) => compareDates(a.day, b.day) || compareText(a.title, b.title))
}

/** `Yesterday`, `Today`, `Tomorrow`, `Thu 31` in the next days, else `dec 14`. */
export function nearDay(day: string, today: string): string {
  if (day === daysAfter(today, -1)) return tr('Yesterday')
  if (day === today) return tr('Today')
  if (day === daysAfter(today, 1)) return tr('Tomorrow')
  const [y, m, d] = day.split('-').map(Number)
  if (day < today || day > daysAfter(today, 7)) return `${monthAbbr(m - 1)} ${d}`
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
