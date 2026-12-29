/**
 * The sections a page can show or hide: URLs, Local paths, Documents. A project
 * starts from the choices of the vault; a Topic or an Item follows its project
 * until it has a choice of its own.
 */
import { tr } from '../lib/i18n/tr'
import { parseJsonObject, parseProjectOverrides } from '../lib/vaultEntityConfig'
import { getProject, updateProject } from './projects'
import { allRows, countRows, oneRow, TABLE_OF, updateRow } from './rows'
import type { Owner } from './types'
import { getProjectConfig, keepDocumentsShown, type HasChoices } from './vaultConfig'

export type Section = 'url' | 'path' | 'documents'

/** Where the choice is: of a project in its JSON, of a Topic or an Item in a column. */
const CHOICE = {
  url: { inProject: 'project_urls', column: 'urls_on' },
  path: { inProject: 'project_local_paths', column: 'paths_on' },
  documents: { inProject: 'project_documents', column: 'documents_on' },
} as const

export function sectionOn({ kind, id }: Owner, section: Section): boolean {
  const { inProject, column } = CHOICE[section]
  if (kind === 'project') return getProjectConfig(getProject(id)!)[inProject]
  const own = oneRow<{ project_id: string; choice: number | null }>(
    `SELECT project_id, ${column} AS choice FROM ${TABLE_OF[kind]} WHERE id = :id`,
    { id },
  )
  if (!own) return false
  if (own.choice !== null) return own.choice === 1
  return sectionOn({ kind: 'project', id: own.project_id }, section)
}

export function showSection({ kind, id }: Owner, section: Section, on: boolean): void {
  const { inProject, column } = CHOICE[section]
  if (kind !== 'project') return updateRow(TABLE_OF[kind], id, { [column]: on })
  const project = getProject(id)
  if (!project) throw new Error(tr('Project not found'))
  if (section === 'documents') keepDocumentsShown([project])
  const { project_urls, project_local_paths, project_documents } = getProjectConfig(project)
  updateProject(id, {
    config_json: JSON.stringify({
      ...parseJsonObject(project.config_json),
      project_urls,
      project_local_paths,
      project_documents,
      [inProject]: on,
    }),
  })
}

/** What is in a section, and turning it off would hide. */
export function countInSection({ kind, id }: Owner, section: Section): number {
  if (section === 'documents') {
    return kind === 'project'
      ? countRows('project_documents WHERE project_id = :id', { id })
      : countRows('entity_documents WHERE owner_kind = :kind AND owner_id = :id', { kind, id })
  }
  const own = '(owner_kind = :kind AND owner_id = :id)'
  // The links of its Topics and Items follow the project.
  const inside = `(owner_kind = 'topic' AND owner_id IN (SELECT id FROM topics WHERE project_id = :id))
    OR (owner_kind = 'item' AND owner_id IN (SELECT id FROM items WHERE project_id = :id))`
  return countRows(
    `entity_links WHERE link_kind = :section AND (${kind === 'project' ? `${own} OR ${inside}` : own})`,
    { kind, id, section },
  )
}

/** The switches of the vault that hide something when turned off. */
export type HidingSwitch =
  | (typeof CHOICE)[Section]['inProject']
  | 'topic_due_dates'
  | 'topic_priority'

/** What turning one off would hide. The projects with a choice of their own keep it. */
export function countBehindSwitch(key: HidingSwitch): number {
  if (key === 'topic_due_dates') {
    return countRows('topics WHERE COALESCE(start_date, end_date, due_at) IS NOT NULL')
  }
  if (key === 'topic_priority') return countRows('topics WHERE priority <> 2')
  const section = (['url', 'path', 'documents'] as const).find((s) => CHOICE[s].inProject === key)!
  return allRows<HasChoices>(`SELECT id, config_json FROM projects`)
    .filter((project) => parseProjectOverrides(project.config_json)[key] === undefined)
    .reduce((n, { id }) => n + countInSection({ kind: 'project', id }, section), 0)
}
