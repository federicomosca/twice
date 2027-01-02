/** What a vault tells its team: the file its own Twice writes in the shared folder. */
import type { AppLanguage } from '../appPrefs'
import type { ItemRelationMode, ItemStatus } from '../../db/types'
import type { NoteNode } from './notes'

/** Raise it when a page already written could not read the new data. */
export const DATA_FORMAT = 1

/** What Topics and Items both have. */
type Work = {
  title: string
  project: string
  /** Its project is HOT. Missing in what was written up to version 4.7. */
  hot?: boolean
  /** Done, but not in production yet. */
  awaitingRelease: boolean
  /** Null when it does not count any more: done or suspended. */
  priority: string | null
  highPriority: boolean
  type: string | null
  stage: string | null
  /** Local calendar days `YYYY-MM-DD`. */
  start: string | null
  due: string | null
  end: string | null
  /** ISO time. */
  updated: string | null
  /** Its web links; `title` can be empty. */
  urls: { title: string; href: string }[]
  /** Only when they are shown. */
  notes?: NoteNode[]
}

export type DashboardItem = Work & {
  status: ItemStatus
  /** The title of its Topic, also of one that is hidden. */
  topic: string | null
  /** Its position in `topics`; null when it is not there. */
  inTopic: number | null
  /** `item` is a position in the same list. */
  related: { mode: ItemRelationMode; item: number }[]
}

/** Its status follows from all its Items; null without any. */
export type DashboardTopic = Work & { status: ItemStatus | null }

export type DashboardData = {
  format: number
  language: AppLanguage
  name: string
  /** ISO time. */
  updated: string
  statuses: Record<ItemStatus, string>
  /** Missing in what was written up to version 4.6. */
  topics?: DashboardTopic[]
  items: DashboardItem[]
}

/** A script with one call: a page opened from disk can load nothing else. */
export function dashboardDataFile(data: DashboardData): string {
  const json = JSON.stringify(data).replace(
    /[<\u2028\u2029]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  )
  return `twiceDashboard(${json})\n`
}
