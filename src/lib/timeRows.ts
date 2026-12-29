import { listTimeEntriesInRange, timeEntryMs } from '../db/timeAndActivity'
import type { TreeAccount, TreeProject } from '../db/types'
import { formatLocalDay, parseStoredDate, toStoredIso } from './formatDate'
import { tr } from './i18n/tr'
import type { Range } from './timePeriod'
import type { ReportRow } from './timeReport'
import { projectItems, treeProjects } from './tree'

/** The time tracked in a period, each entry with the names of what it is on. */
export function trackedRows(
  tree: TreeAccount[],
  unassigned: TreeProject[],
  { start, end }: Range,
): ReportRow[] {
  // By id of the Item, or of the Topic for the time tracked on the Topic itself.
  const places = new Map<string, Omit<ReportRow, 'day' | 'ms'>>()
  for (const { project, account } of treeProjects(tree, unassigned)) {
    const around = {
      accountId: account?.id ?? '',
      accountName: account?.name ?? tr('No account'),
      projectId: project.id,
      projectName: project.name,
    }
    for (const { id, title } of project.topics) {
      places.set(id, { ...around, topicId: id, topicTitle: title, itemId: '', itemTitle: '' })
    }
    for (const { item, topic } of projectItems(project)) {
      places.set(item.id, {
        ...around,
        topicId: topic?.id ?? '',
        topicTitle: topic?.title ?? tr('Quick Items'),
        itemId: item.id,
        itemTitle: item.title,
      })
    }
  }

  const now = Date.now()
  return listTimeEntriesInRange(toStoredIso(start), toStoredIso(end)).flatMap((entry) => {
    const place = places.get(entry.item_id ?? entry.topic_id ?? '')
    if (!place) return []
    const at = parseStoredDate(entry.started_at)
    const day = at ? formatLocalDay(at) : entry.started_at.slice(0, 10)
    return [{ ...place, day, ms: timeEntryMs(entry, now) }]
  })
}
