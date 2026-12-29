/** Projects: create, change, archive, order the Hot ones, and the tree of the sidebar. */
import type { SqlValue } from 'sql.js'
import { v4 as uuid } from 'uuid'
import { normalizeCalendarDateTime } from '../lib/calendarDates'
import { tr } from '../lib/i18n/tr'
import { ITEM_LIST_ORDER_SQL, sortItems, sortTopicsInProject } from '../lib/itemSort'
import { getAccount, mapAccount } from './accounts'
import { deleteBookPageLinks } from './books'
import { getDatabase, persistDatabase } from './client'
import { deleteEntityDocuments } from './documents'
import { mapItem } from './items'
import { deleteAssignments } from './people'
import { deleteRelationsForItems } from './relations'
import { allRows, bool, nowIso, oneRow } from './rows'
import { mapDueDay, mapTopic } from './topics'
import type { Item, Project, Topic, TreeAccount, TreeProject } from './types'
import { getVaultEntityConfig } from './vaultConfig'

function mapProject(r: Record<string, SqlValue>): Project {
  const rawAccount = r.account_id
  return {
    id: String(r.id),
    account_id:
      rawAccount == null || rawAccount === '' ? null : String(rawAccount),
    name: String(r.name),
    summary: String(r.summary ?? ''),
    start_date: mapDueDay(r.start_date),
    end_date: mapDueDay(r.end_date),
    gitlab_url: r.gitlab_url == null ? null : String(r.gitlab_url),
    hot: bool(Number(r.hot ?? 0)),
    hot_sort_order: Number(r.hot_sort_order ?? 0),
    online: bool(Number(r.online ?? 0)),
    archived: bool(Number(r.archived ?? 0)),
    config_json: String(r.config_json ?? ''),
    created_at: String(r.created_at),
  }
}

function nestProject(
  project: Project,
  topics: Topic[],
  items: Item[],
): TreeProject {
  const projectTopics = topics.filter((t) => t.project_id === project.id)
  return {
    ...project,
    topics: sortTopicsInProject(
      projectTopics.map((topic) => ({
        ...topic,
        items: sortItems(
          items.filter((i) => i.topic_id === topic.id),
          () => topic.stage,
        ),
      })),
    ),
    looseItems: sortItems(
      items.filter((i) => i.project_id === project.id && i.topic_id == null),
    ),
  }
}

/** Hot projects: manual order, then name. */
export function compareHotProjects(a: Project, b: Project): number {
  if (a.hot_sort_order !== b.hot_sort_order) {
    return a.hot_sort_order - b.hot_sort_order
  }
  return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
}

export function listTree(): TreeAccount[] {
  const accounts = allRows(
    `SELECT * FROM accounts ORDER BY name COLLATE NOCASE`,
  ).map(mapAccount)

  const projects = allRows(
    `SELECT * FROM projects ORDER BY name COLLATE NOCASE`,
  ).map(mapProject)

  const topics = allRows(`SELECT * FROM topics ORDER BY created_at DESC`).map(mapTopic)

  const items = allRows(
    `SELECT * FROM items ORDER BY ${ITEM_LIST_ORDER_SQL}`,
  ).map(mapItem)

  return accounts.map((account) => ({
    ...account,
    projects: projects
      .filter((p) => p.account_id === account.id && !p.archived)
      .map((project) => nestProject(project, topics, items)),
  }))
}

/** Active projects with no Account (optional account). */
export function listUnassignedTreeProjects(): TreeProject[] {
  const projects = allRows(
    `SELECT * FROM projects
     WHERE (account_id IS NULL OR account_id = '') AND archived = 0
     ORDER BY name COLLATE NOCASE`,
  ).map(mapProject)
  if (projects.length === 0) return []
  const topics = allRows(`SELECT * FROM topics ORDER BY created_at DESC`).map(mapTopic)
  const items = allRows(
    `SELECT * FROM items ORDER BY ${ITEM_LIST_ORDER_SQL}`,
  ).map(mapItem)
  return projects.map((project) => nestProject(project, topics, items))
}

export function getProject(id: string): Project | null {
  const row = oneRow(`SELECT * FROM projects WHERE id = :id`, { ':id': id })
  return row ? mapProject(row) : null
}

/** A project, archived or not, with its Topics and Items. */
export function getTreeProject(id: string): TreeProject | null {
  const project = getProject(id)
  if (!project) return null
  const by = { ':id': id }
  const topics = allRows(`SELECT * FROM topics WHERE project_id = :id ORDER BY created_at DESC`, by)
  const items = allRows(
    `SELECT * FROM items WHERE project_id = :id ORDER BY ${ITEM_LIST_ORDER_SQL}`,
    by,
  )
  return nestProject(project, topics.map(mapTopic), items.map(mapItem))
}

/** Counts used in delete confirmations. */
export function countProjectChildren(projectId: string): {
  topics: number
  items: number
} {
  const topics = Number(
    allRows(`SELECT COUNT(*) AS n FROM topics WHERE project_id = :id`, {
      ':id': projectId,
    })[0]?.n ?? 0,
  )
  const items = Number(
    allRows(`SELECT COUNT(*) AS n FROM items WHERE project_id = :id`, {
      ':id': projectId,
    })[0]?.n ?? 0,
  )
  return { topics, items }
}

export function createProject(input: {
  /** Omit / null = project with no Account. */
  account_id?: string | null
  name: string
  summary?: string
  gitlab_url?: string | null
  start_date?: string | null
}): Project {
  const db = getDatabase()
  const id = uuid()
  const created_at = nowIso()
  const accountId = input.account_id?.trim() ? input.account_id.trim() : null
  if (accountId && !getAccount(accountId)) {
    throw new Error(tr('Account not found'))
  }
  // A new project starts from the choices of the vault, then keeps its own.
  const { project_urls, project_local_paths, project_documents, progress_phases } =
    getVaultEntityConfig()
  db.run(
    `INSERT INTO projects (
      id, account_id, name, summary, start_date, end_date, gitlab_url,
      hot, hot_sort_order, online, archived, crm, config_json, created_at
    ) VALUES (
      :id, :account_id, :name, :summary, :start_date, NULL, :gitlab_url,
      0, 0, 0, 0, 1, :config_json, :created_at
    )`,
    {
      ':id': id,
      ':account_id': accountId,
      ':name': input.name.trim(),
      ':summary': input.summary?.trim() ?? '',
      ':start_date': normalizeCalendarDateTime(input.start_date ?? null),
      ':gitlab_url': input.gitlab_url ?? null,
      ':config_json': JSON.stringify({
        project_urls,
        project_local_paths,
        project_documents,
        progress_phases,
      }),
      ':created_at': created_at,
    },
  )
  persistDatabase()
  return getProject(id)!
}

export function updateProject(
  id: string,
  patch: Partial<
    Pick<
      Project,
      | 'name'
      | 'summary'
      | 'gitlab_url'
      | 'start_date'
      | 'end_date'
      | 'hot'
      | 'hot_sort_order'
      | 'online'
      | 'archived'
      | 'config_json'
    >
  >,
): Project {
  const current = getProject(id)
  if (!current) throw new Error(tr('Project not found'))
  const next = { ...current, ...patch }
  if (patch.start_date !== undefined) {
    next.start_date = normalizeCalendarDateTime(patch.start_date)
  }
  if (patch.end_date !== undefined) {
    next.end_date = normalizeCalendarDateTime(patch.end_date)
  }
  const db = getDatabase()
  db.run(
    `UPDATE projects SET
      name = :name,
      summary = :summary,
      gitlab_url = :gitlab_url,
      start_date = :start_date,
      end_date = :end_date,
      hot = :hot,
      hot_sort_order = :hot_sort_order,
      online = :online,
      archived = :archived,
      config_json = :config_json
     WHERE id = :id`,
    {
      ':id': id,
      ':name': next.name,
      ':summary': next.summary,
      ':gitlab_url': next.gitlab_url,
      ':start_date': next.start_date,
      ':end_date': next.end_date,
      ':hot': next.hot ? 1 : 0,
      ':hot_sort_order': next.hot_sort_order,
      ':online': next.online ? 1 : 0,
      ':archived': next.archived ? 1 : 0,
      ':config_json': next.config_json,
    },
  )
  persistDatabase()
  return getProject(id)!
}

function nextHotSortOrder(): number {
  const row = oneRow(
    `SELECT COALESCE(MAX(hot_sort_order), -1) AS m FROM projects WHERE hot != 0 AND archived = 0`,
    {},
  )
  return Number(row?.m ?? -1) + 1
}

/** Toggle project Hot and keep Progress tile Hot flags in sync (same project Hot). */
export function setProjectHot(id: string, hot: boolean): Project {
  const current = getProject(id)
  if (!current) throw new Error(tr('Project not found'))
  const patch: Partial<Pick<Project, 'hot' | 'hot_sort_order'>> = { hot }
  // Newly Hot → append after existing Hot; unmark keeps prior order for re-Hot.
  if (hot && !current.hot) {
    patch.hot_sort_order = nextHotSortOrder()
  }
  const project = updateProject(id, patch)
  const db = getDatabase()
  db.run(`UPDATE progress_entries SET hot = :hot WHERE project_id = :id`, {
    ':id': id,
    ':hot': hot ? 1 : 0,
  })
  persistDatabase()
  return project
}

/**
 * Move a Hot project one step up/down among Hot projects.
 * Non-Hot projects are ignored; Hot always stays above non-Hot in Pickup.
 */
export function moveHotProject(
  id: string,
  direction: 'up' | 'down',
): boolean {
  const project = getProject(id)
  if (!project?.hot || project.archived) return false

  const hot = allRows(
    `SELECT id, hot_sort_order, name FROM projects
     WHERE hot != 0 AND archived = 0
     ORDER BY hot_sort_order ASC, name COLLATE NOCASE ASC, id ASC`,
  )
  const idx = hot.findIndex((row) => String(row.id) === id)
  if (idx < 0) return false
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1
  if (swapIdx < 0 || swapIdx >= hot.length) return false

  const db = getDatabase()
  // Normalize sequential orders first so ties (legacy 0s) still swap correctly.
  for (let i = 0; i < hot.length; i++) {
    const rowId = String(hot[i].id)
    if (Number(hot[i].hot_sort_order) !== i) {
      db.run(`UPDATE projects SET hot_sort_order = :o WHERE id = :id`, {
        ':o': i,
        ':id': rowId,
      })
      hot[i].hot_sort_order = i
    }
  }

  const a = Number(hot[idx].hot_sort_order)
  const b = Number(hot[swapIdx].hot_sort_order)
  db.run(`UPDATE projects SET hot_sort_order = :o WHERE id = :id`, {
    ':o': b,
    ':id': String(hot[idx].id),
  })
  db.run(`UPDATE projects SET hot_sort_order = :o WHERE id = :id`, {
    ':o': a,
    ':id': String(hot[swapIdx].id),
  })
  persistDatabase()
  return true
}

/** Toggle project Online (live / in esercizio) — shown on Progress next to Hot. */
export function setProjectOnline(id: string, online: boolean): Project {
  return updateProject(id, { online })
}

export function setProjectArchived(id: string, archived: boolean): Project {
  return updateProject(id, { archived })
}

export type ArchivedProjectRow = Project & {
  account_name: string
  account_color: string
}

/** Archived projects for the Archive view (not in the active sidebar tree). */
export function listArchivedProjects(): ArchivedProjectRow[] {
  return allRows(
    `SELECT p.*, a.name AS account_name, a.color AS account_color
     FROM projects p
     LEFT JOIN accounts a ON a.id = p.account_id
     WHERE p.archived = 1
     ORDER BY p.name COLLATE NOCASE`,
  ).map((r) => ({
    ...mapProject(r),
    account_name: String(r.account_name ?? ''),
    account_color: String(r.account_color ?? '#3d6ea8'),
  }))
}

/** Delete project (cascades topics/items/Progress entries/docs); unlinks notes + links. */
export function deleteProject(id: string): void {
  if (!getProject(id)) throw new Error(tr('Project not found'))
  const db = getDatabase()
  db.run(`UPDATE notes SET project_id = NULL WHERE project_id = :id`, {
    ':id': id,
  })
  const topicIds = allRows(`SELECT id FROM topics WHERE project_id = :id`, {
    ':id': id,
  }).map((r) => String(r.id))
  const itemIds = allRows(`SELECT id FROM items WHERE project_id = :id`, {
    ':id': id,
  }).map((r) => String(r.id))
  db.run(
    `DELETE FROM entity_links WHERE owner_kind = 'project' AND owner_id = :id`,
    { ':id': id },
  )
  for (const topicId of topicIds) {
    db.run(
      `DELETE FROM entity_links WHERE owner_kind = 'topic' AND owner_id = :id`,
      { ':id': topicId },
    )
  }
  for (const itemId of itemIds) {
    db.run(
      `DELETE FROM entity_links WHERE owner_kind = 'item' AND owner_id = :id`,
      { ':id': itemId },
    )
  }
  deleteRelationsForItems(itemIds)
  deleteEntityDocuments('topic', topicIds)
  deleteBookPageLinks('project', [id])
  deleteBookPageLinks('topic', topicIds)
  deleteEntityDocuments('item', itemIds)
  deleteAssignments('topic', topicIds)
  deleteAssignments('item', itemIds)
  db.run(
    `DELETE FROM knowledge_page_topics WHERE page_id IN (SELECT id FROM knowledge_pages WHERE project_id = :id)`,
    { ':id': id },
  )
  db.run(`DELETE FROM knowledge_pages WHERE project_id = :id`, { ':id': id })
  db.run(`DELETE FROM knowledge_fields WHERE project_id = :id`, { ':id': id })
  db.run(`DELETE FROM projects WHERE id = :id`, { ':id': id })
  persistDatabase()
}

/** Move a project to another account, or clear Account (null). */
export function moveProject(
  projectId: string,
  accountId: string | null,
): Project {
  const project = getProject(projectId)
  if (!project) throw new Error(tr('Project not found'))
  const nextId = accountId?.trim() ? accountId.trim() : null
  if (nextId && !getAccount(nextId)) throw new Error(tr('Account not found'))
  if (project.account_id === nextId) return project
  const db = getDatabase()
  db.run(`UPDATE projects SET account_id = :account_id WHERE id = :id`, {
    ':account_id': nextId,
    ':id': projectId,
  })
  persistDatabase()
  return getProject(projectId)!
}
