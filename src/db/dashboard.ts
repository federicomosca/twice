/**
 * Team dashboard: after each save, the items not hidden are written as a
 * read-only page to a folder colleagues can open. The page is plain text even
 * when the vault is encrypted, so only the fields below ever reach it.
 */
import { flushPersist, getOpenVaultId, subscribeVaultSaved } from './client'
import { queueDashboard, removeDashboard, writeDashboard } from './desktopStore'
import { isDesktopApp } from '../lib/desktop'
import { listPeople, readAssignees } from './people'
import { readTree } from './tree'
import { getVaultEntityConfig } from './vaultConfig'
import {
  renderDashboard,
  type DashboardData,
  type DashboardItem,
  type DashboardPerson,
} from '../lib/dashboardHtml'
import {
  hasBackupInside,
  dashboardPref,
} from '../lib/dashboardPref'
import { formatLocalDay, parseStoredDate } from '../lib/formatDate'
import { isActivePriorityStatus, itemVisualStatus } from '../lib/itemStatus'
import { compareItems } from '../lib/sort'
import { projectItems, treeProjects } from '../lib/tree'
import type { LabeledOption } from '../lib/vaultEntityConfig'
import { scrubSecrets } from '../lib/scrubSecrets'
import { errorDetail } from '../lib/errors'
import { getActiveVaultId } from '../lib/vaults'
import { tr } from '../lib/i18n/tr'
import type { AppLanguage } from '../lib/appPrefs'

const WRITE_DELAY_MS = 30_000
const RETRY_MS = 60_000
const DONE_DAYS = 7

function label(
  options: LabeledOption[],
  id: string | null,
  language: AppLanguage,
): string | null {
  if (!id) return null
  const option = options.find((o) => o.id === id)
  if (!option) return scrubSecrets(id)
  return language === 'it'
    ? option.label_it || option.label_en
    : option.label_en || option.label_it
}

/** What the page shows. Throws when the owner has no name yet. */
export function collectDashboard(
  language: AppLanguage,
  now = new Date(),
): DashboardData {
  const people = listPeople()
  const owner = people.find((p) => p.is_me)
  if (!owner) throw new Error(tr('Add your own name under People first'))
  const config = getVaultEntityConfig()
  const oldest = new Date(now)
  oldest.setDate(oldest.getDate() - DONE_DAYS)
  const firstDay = formatLocalDay(oldest)
  const publicPerson = ({ id, name, role }: DashboardPerson) => ({
    id,
    name,
    role,
  })

  const shown = treeProjects(readTree())
    .flatMap(({ project }) => projectItems(project).map((place) => ({ ...place, project })))
    .filter(({ item }) => !item.dashboard_hidden)
    .sort((a, b) => compareItems(a.item, b.item))
  const assigneesOf = readAssignees()

  const items: DashboardItem[] = []
  for (const { item, topic, project } of shown) {
    const doneOn = item.end_date?.slice(0, 10) ?? null
    if (item.status === 'done' && (!doneOn || doneOn < firstDay)) continue
    const assignees = assigneesOf({ ...item, kind: 'item' })
    items.push({
      title: scrubSecrets(item.title),
      project: scrubSecrets(project.name),
      topic: topic ? scrubSecrets(topic.title) : null,
      status: item.status,
      highPriority: isActivePriorityStatus(item.status) && item.priority === 1,
      type: label(config.item_types, item.item_type, language),
      stage: label(config.stages, item.stage, language),
      awaitingRelease: itemVisualStatus(item) === 'done_pending',
      toRelease: item.to_release,
      due: item.due_at ?? topic?.due_at ?? null,
      doneOn,
      updated: parseStoredDate(item.updated_at),
      people: people
        .filter((p) => (assignees.length > 0 ? assignees.includes(p.id) : p.is_me))
        .map(publicPerson),
    })
  }
  const status = (id: DashboardItem['status']) =>
    label(config.statuses, id, language) ?? id
  return {
    people: people.map(publicPerson),
    owner: owner.name,
    statusLabels: {
      in_progress: status('in_progress'),
      todo: status('todo'),
      suspended: status('suspended'),
      done: status('done'),
    },
    items,
  }
}

const timers = new Map<string, ReturnType<typeof setTimeout>>()
/** One file operation at a time. */
let chain: Promise<void> = Promise.resolve()

const listeners = new Set<() => void>()
let version = 0

function changed(): void {
  version++
  for (const listener of listeners) listener()
}

export function subscribeDashboard(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Changes whenever the stored outcome does. */
export function getDashboardVersion(): number {
  return version
}

function report(
  vaultId: string,
  patch: Parameters<typeof dashboardPref.save>[0],
): void {
  dashboardPref.save(patch, vaultId)
  changed()
}

function clearTimer(vaultId: string): void {
  clearTimeout(timers.get(vaultId))
  timers.delete(vaultId)
}

function schedule(vaultId: string, ms: number): void {
  // The first change starts the wait: steady typing cannot postpone the page.
  if (timers.has(vaultId)) return
  timers.set(
    vaultId,
    setTimeout(() => {
      timers.delete(vaultId)
      void enqueue(() => write(vaultId))
    }, ms),
  )
}

function enqueue(task: () => Promise<void>): Promise<void> {
  chain = chain.then(task)
  return chain
}

/** Hand the current page to the desktop side, which also writes it on quit. */
async function queue(vaultId: string): Promise<boolean> {
  // Only the open vault can be read; the others keep the page queued earlier.
  if (getOpenVaultId() !== vaultId) return false
  const { folder, filename, language } = dashboardPref.load(vaultId)
  try {
    if (!folder.trim()) throw new Error(tr('Choose the shared folder'))
    if (hasBackupInside(folder)) {
      throw new Error(
        tr('Backups are saved in this folder too: colleagues could open the whole vault. Choose another folder for one of them'),
      )
    }
    const now = new Date()
    const content = renderDashboard(
      collectDashboard(language, now),
      language,
      now,
    )
    await queueDashboard({ vaultId, folder, filename, content })
    return true
  } catch (err) {
    report(vaultId, { lastError: errorDetail(err) })
    return false
  }
}

async function write(vaultId: string): Promise<void> {
  const before = dashboardPref.load(vaultId)
  if (!before.enabled) return
  try {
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
    schedule(vaultId, RETRY_MS)
  }
}

/** Remove pages from folders no longer used; what fails is tried again later. */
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
      lastError = `The old page is still in ${path}: ${errorDetail(err)}`
    }
  }
  report(vaultId, { stalePaths: left, lastError })
}

/** Write the page now. Never throws: the outcome is in the settings. */
export async function refreshDashboard(): Promise<void> {
  const vaultId = getActiveVaultId()
  if (!isDesktopApp()) return
  if (!dashboardPref.load(vaultId).enabled) {
    return enqueue(() => removeStale(vaultId))
  }
  await flushPersist()
  if (!(await queue(vaultId))) return
  clearTimer(vaultId)
  return enqueue(() => write(vaultId))
}

/** Stop sharing: remove the page. Returns false when it could not be removed. */
export async function stopDashboard(
  vaultId = getActiveVaultId(),
): Promise<boolean> {
  if (!isDesktopApp()) return true
  clearTimer(vaultId)
  await enqueue(async () => {
    clearTimer(vaultId)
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
    if (queued) schedule(vaultId, WRITE_DELAY_MS)
  })
})
