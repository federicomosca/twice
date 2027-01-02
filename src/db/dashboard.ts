/**
 * Team dashboard: after each save, the Topics and Items not hidden are written as a file of
 * data in a folder shared with colleagues, where one page shows what everyone's
 * Twice has written. Each vault writes its own file only. It is plain text even
 * when the vault is encrypted, so only the fields below ever reach it.
 */
import { flushPersist, subscribeVaultSaved } from '../vault/saveVault'
import { getOpenVault } from '../vault/current'
import {
  queueDashboard,
  readDashboardFolder,
  removeDashboard,
  writeDashboard,
  writeDashboardPage,
} from '../vault/desktopStore'
import { isDesktopApp } from '../lib/desktop'
import { getMyName } from './people'
import { allRows } from './rows'
import { sectionOn } from './sections'
import { readTree } from './tree'
import { getVaultEntityConfig } from './vaultConfig'
import { vaultQueue } from '../vault/vaultQueue'
import {
  DATA_FORMAT,
  dashboardDataFile,
  type DashboardData,
  type DashboardItem,
  type DashboardTopic,
} from '../lib/dashboard/data'
import { noteTree } from '../lib/dashboard/notes'
import { shareableUrl } from '../lib/dashboard/urls'
import { isPageCurrent, renderDashboardPage } from '../lib/dashboard/page'
import {
  hasBackupInside,
  dashboardPref,
} from '../lib/dashboardPref'
import { formatLocalDay, parseStoredDate } from '../lib/formatDate'
import { isOpenItemStatus, itemVisualStatus, topicHasPriority, topicStatus } from '../lib/itemStatus'
import { compareItems, sortTopicsInProject } from '../lib/sort'
import { projectItems, treeProjects } from '../lib/tree'
import { optionLabel, type LabeledOption } from '../lib/vaultEntityConfig'
import { scrubSecrets } from '../lib/scrubSecrets'
import { errorDetail } from '../lib/errors'
import { signal } from '../lib/signal'
import { getActiveVaultId } from '../vault/registry'
import { tr } from '../lib/i18n/tr'
import type { AppLanguage } from '../lib/appPrefs'

const WRITE_DELAY_MS = 10_000
const RETRY_MS = 60_000
const DONE_DAYS = 7

function label(options: LabeledOption[], id: string | null, language: AppLanguage): string | null {
  if (!id) return null
  const option = options.find((o) => o.id === id)
  return scrubSecrets(optionLabel(option, id, language))
}

/** The web links of the Topics or Items, by owner. Not where their section is turned off. */
function readUrls(kind: 'topic' | 'item'): Map<string, DashboardItem['urls']> {
  const links = allRows<{ owner_id: string; title: string; value: string }>(
    `SELECT owner_id, title, value FROM entity_links WHERE owner_kind = :kind AND link_kind = 'url'
     ORDER BY sort_order, created_at`,
    { kind },
  )
  const byOwner = Map.groupBy(links, (link) => link.owner_id)
  return new Map(
    [...byOwner].map(([id, own]) => [
      id,
      !sectionOn({ kind, id }, 'url')
        ? []
        : own.flatMap(({ title, value }) => {
            const href = shareableUrl(value)
            return href ? [{ title: scrubSecrets(title.trim()), href }] : []
          }),
    ]),
  )
}

const day = (value: string | null | undefined) => value?.slice(0, 10) ?? null

/** What colleagues see. Throws when the owner has no name yet. */
export function collectDashboard(
  language: AppLanguage,
  now = new Date(),
): DashboardData {
  const name = getMyName()
  if (!name) throw new Error(tr('Write your name first'))
  const config = getVaultEntityConfig()
  const oldest = new Date(now)
  oldest.setDate(oldest.getDate() - DONE_DAYS)
  const firstDay = formatLocalDay(oldest)

  const isRecent = (end: string | null) => (day(end) ?? '') >= firstDay
  const priorityOf = (value: number) => ({
    priority: optionLabel(config.priorities.find((p) => p.value === value), '', language),
    highPriority: value === 1,
  })
  const NO_PRIORITY = { priority: null, highPriority: false }

  const projects = treeProjects(readTree())
  const shownTopics = sortTopicsInProject(
    projects
      .flatMap(({ project }) => project.topics)
      .filter((topic) => !topic.dashboard_hidden)
      .filter(
        ({ items }) => topicStatus(items) !== 'done' || items.some((item) => isRecent(item.end_date)),
      ),
  )
  const projectName = new Map(projects.map(({ project }) => [project.id, scrubSecrets(project.name)]))
  const hot = new Set(projects.flatMap(({ project }) => (project.hot ? [project.id] : [])))
  const topicUrls = readUrls('topic')
  const topics = shownTopics.map((topic): DashboardTopic => {
    const status = topicStatus(topic.items)
    const isDone = status === 'done' || status === 'done_pending'
    const hasDates = config.topic_due_dates
    return {
      title: scrubSecrets(topic.title),
      project: projectName.get(topic.project_id)!,
      hot: hot.has(topic.project_id),
      status: isDone ? 'done' : (status ?? null),
      awaitingRelease: status === 'done_pending',
      ...(config.topic_priority && topicHasPriority(topic.items) ? priorityOf(topic.priority) : NO_PRIORITY),
      type: label(config.item_types, topic.topic_type, language),
      stage: label(config.stages, topic.stage, language),
      start: hasDates ? day(topic.start_date) : null,
      due: hasDates ? day(topic.due_at) : null,
      end: hasDates && isDone ? day(topic.end_date) : null,
      updated: parseStoredDate(topic.updated_at)?.toISOString() ?? null,
      urls: topicUrls.get(topic.id) ?? [],
      ...(topic.dashboard_notes ? { notes: noteTree(topic.notes) } : {}),
    }
  })
  const topicPosition = new Map(shownTopics.map(({ id }, i) => [id, i]))

  const shown = projects
    .flatMap(({ project }) => projectItems(project).map((place) => ({ ...place, project })))
    .filter(({ item }) => !item.dashboard_hidden)
    .filter(({ item }) => item.status !== 'done' || isRecent(item.end_date))
    .sort((a, b) => compareItems(a.item, b.item))

  const urls = readUrls('item')
  const items = shown.map(({ item, topic, project }): DashboardItem => {
    return {
      title: scrubSecrets(item.title),
      project: projectName.get(project.id)!,
      hot: project.hot,
      topic: topic ? scrubSecrets(topic.title) : null,
      inTopic: (topic && topicPosition.get(topic.id)) ?? null,
      status: item.status,
      awaitingRelease: itemVisualStatus(item) === 'done_pending',
      ...(isOpenItemStatus(item.status) ? priorityOf(item.priority) : NO_PRIORITY),
      type: label(config.item_types, item.item_type, language),
      stage: label(config.stages, item.stage, language),
      start: day(item.start_date),
      due: day(item.due_at ?? topic?.due_at),
      end: day(item.end_date),
      updated: parseStoredDate(item.updated_at)?.toISOString() ?? null,
      related: [],
      urls: urls.get(item.id) ?? [],
      ...(item.dashboard_notes ? { notes: noteTree(item.body) } : {}),
    }
  })

  // Only between Items that are both shown.
  const position = new Map(shown.map(({ item }, i) => [item.id, i]))
  for (const relation of allRows<{ a: string; b: string; kind: 'related' | 'depends_on' }>(
    `SELECT item_a_id AS a, item_b_id AS b, kind FROM item_relations ORDER BY created_at`,
  )) {
    const [a, b] = [position.get(relation.a), position.get(relation.b)]
    if (a === undefined || b === undefined) continue
    items[a]!.related.push({ mode: relation.kind, item: b })
    items[b]!.related.push({ mode: relation.kind === 'related' ? 'related' : 'blocks', item: a })
  }

  const status = (id: DashboardItem['status']) => label(config.statuses, id, language) ?? id
  return {
    format: DATA_FORMAT,
    language,
    name: scrubSecrets(name),
    updated: now.toISOString(),
    statuses: {
      in_progress: status('in_progress'),
      todo: status('todo'),
      suspended: status('suspended'),
      done: status('done'),
    },
    topics,
    items,
  }
}

const writes = vaultQueue(write)

const outcomeChange = signal()
export const subscribeDashboard = outcomeChange.subscribe
let version = 0

/** Changes whenever the stored outcome does. */
export function getDashboardVersion(): number {
  return version
}

function report(
  vaultId: string,
  patch: Parameters<typeof dashboardPref.save>[0],
): void {
  dashboardPref.save(patch, vaultId)
  version++
  outcomeChange.notify()
}

/** Hand the current data to the desktop side, which also writes it on quit. */
async function queue(vaultId: string): Promise<boolean> {
  // Only the open vault can be read; the others keep what was queued earlier.
  if (getOpenVault()?.id !== vaultId) return false
  const { folder, filename, language } = dashboardPref.load(vaultId)
  try {
    if (!folder.trim()) throw new Error(tr('Choose the shared folder'))
    if (hasBackupInside(folder)) {
      throw new Error(
        tr('Backups are saved in this folder too: colleagues could open the whole vault. Choose another folder for one of them'),
      )
    }
    const content = dashboardDataFile(collectDashboard(language))
    await queueDashboard({ vaultId, folder, filename: dataName(filename), content })
    return true
  } catch (err) {
    report(vaultId, { lastError: errorDetail(err) })
    return false
  }
}

/** Up to version 4.5 each vault had a page of its own, with the same name. */
const dataName = (filename: string) => filename.replace(/\.html$/, '.js')

/** Make sure that the page of the team loads this vault's data, and everyone else's. */
async function updatePage(folder: string, filename: string): Promise<void> {
  const { files, page } = await readDashboardFolder(folder)
  const all = [...new Set([...files, filename])].sort()
  if (!isPageCurrent(page, all)) await writeDashboardPage(folder, await renderDashboardPage(all))
}

async function write(vaultId: string): Promise<void> {
  const before = dashboardPref.load(vaultId)
  if (!before.enabled) return
  try {
    // Before the data: if it fails these stay queued, and both are tried again.
    await updatePage(before.folder, dataName(before.filename))
    const path = await writeDashboard(vaultId)
    if (!path) return
    const moved = before.lastPath && before.lastPath !== path
    report(vaultId, {
      lastWriteAt: new Date().toISOString(),
      lastPath: path,
      lastError: null,
      stalePaths: [
        ...before.stalePaths,
        ...(moved ? [before.lastPath!] : []),
      ].filter((p) => p !== path),
    })
    await removeStale(vaultId)
  } catch (err) {
    report(vaultId, { lastError: errorDetail(err) })
    writes.later(vaultId, RETRY_MS)
  }
}

/** Remove this vault's files no longer used; what fails is tried again later. */
async function removeStale(vaultId: string): Promise<void> {
  const left: string[] = []
  let lastError: string | null = null
  const { stalePaths } = dashboardPref.load(vaultId)
  if (stalePaths.length === 0) return
  for (const path of stalePaths) {
    try {
      await removeDashboard(vaultId, path)
    } catch (err) {
      left.push(path)
      lastError = tr('The old file is still there: {0} ({1})', path, errorDetail(err))
    }
  }
  report(vaultId, { stalePaths: left, lastError })
}

/** Write the data now. Never throws: the outcome is in the settings. */
export async function refreshDashboard(): Promise<void> {
  const vaultId = getActiveVaultId()
  if (!isDesktopApp()) return
  if (!dashboardPref.load(vaultId).enabled) {
    return writes.add(() => removeStale(vaultId))
  }
  await flushPersist()
  if (await queue(vaultId)) return writes.now(vaultId)
}

/** Stop sharing: remove this vault's data. Returns false when it could not be removed. */
export async function stopDashboard(
  vaultId = getActiveVaultId(),
): Promise<boolean> {
  if (!isDesktopApp()) return true
  writes.cancel(vaultId)
  await writes.add(async () => {
    // One that failed meanwhile would try again.
    writes.cancel(vaultId)
    const { lastPath, stalePaths } = dashboardPref.load(vaultId)
    report(vaultId, {
      enabled: false,
      lastPath: null,
      lastWriteAt: null,
      lastError: null,
      stalePaths: lastPath ? [...stalePaths, lastPath] : stalePaths,
    })
    await removeStale(vaultId)
  })
  return dashboardPref.load(vaultId).stalePaths.length === 0
}

subscribeVaultSaved((vaultId) => {
  if (!isDesktopApp() || !dashboardPref.load(vaultId).enabled) return
  void queue(vaultId).then((queued) => {
    if (queued) writes.later(vaultId, WRITE_DELAY_MS)
  })
})
