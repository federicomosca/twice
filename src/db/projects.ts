/** Projects: create, change, archive, order the Hot ones. */
import { normalizeCalendarDateTime } from '../lib/calendarDates'
import { compareProjects, moveByOne } from '../lib/sort'
import { allRows, countRows, insertRow, nextPlace, nowIso, oneRow, saveOrder, updateRow, write } from './rows'
import type { Project } from './types'
import { getVaultEntityConfig } from './vaultConfig'

export const mapProject = <T extends Project>(row: T): T => ({
  ...row,
  start_date: normalizeCalendarDateTime(row.start_date),
  end_date: normalizeCalendarDateTime(row.end_date),
  hot: Boolean(row.hot),
  online: Boolean(row.online),
  archived: Boolean(row.archived),
})

export function getProject(id: string): Project | null {
  const row = oneRow<Project>(`SELECT * FROM projects WHERE id = :id`, { id })
  return row && mapProject(row)
}

export function createProject(input: { name: string; account_id?: string | null }): Project {
  // A new project starts from the choices of the vault, then keeps its own.
  const { project_urls, project_local_paths, project_documents, progress_phases } =
    getVaultEntityConfig()
  const id = insertRow('projects', {
    name: input.name.trim(),
    account_id: input.account_id || null,
    config_json: JSON.stringify({
      project_urls,
      project_local_paths,
      project_documents,
      progress_phases,
    }),
    created_at: nowIso(),
  })
  return getProject(id)!
}

export function countInProject(id: string): { topics: number; items: number } {
  return {
    topics: countRows('topics WHERE project_id = :id', { id }),
    items: countRows('items WHERE project_id = :id', { id }),
  }
}

export type ProjectPatch = Partial<
  Pick<
    Project,
    'name' | 'summary' | 'account_id' | 'start_date' | 'online' | 'archived' | 'config_json'
  >
>

export function updateProject(id: string, patch: ProjectPatch): void {
  const start_date = patch.start_date && normalizeCalendarDateTime(patch.start_date)
  updateRow('projects', id, { ...patch, start_date })
}

/* ---------- Hot ---------- */

const HOT = 'projects WHERE hot = 1 AND archived = 0'

/** Hot or not, also on its Progress tiles. A new Hot project goes after the others. */
export function setProjectHot(id: string, hot: boolean): void {
  updateRow('projects', id, {
    hot,
    hot_sort_order: hot ? nextPlace(HOT, {}, 'hot_sort_order') : undefined,
  })
  write(`UPDATE progress_entries SET hot = :hot WHERE project_id = :id`, { id, hot })
}

/** Move a Hot project one place up or down among the Hot ones. */
export function moveHotProject(id: string, direction: 'up' | 'down'): void {
  const hot = allRows<Project>(`SELECT * FROM ${HOT}`).map(mapProject).sort(compareProjects)
  saveOrder('projects', moveByOne(hot.map((p) => p.id), id, direction), 'hot_sort_order')
}

/* ---------- Archive ---------- */

export type ArchivedProject = Project & {
  account_name: string | null
  account_color: string | null
}

/** They are not in the tree of the sidebar, only in the Archive. */
export function listArchivedProjects(): ArchivedProject[] {
  return allRows<ArchivedProject>(
    `SELECT p.*, a.name AS account_name, a.color AS account_color
     FROM projects p LEFT JOIN accounts a ON a.id = p.account_id
     WHERE p.archived = 1
     ORDER BY p.name COLLATE NOCASE`,
  ).map(mapProject)
}
