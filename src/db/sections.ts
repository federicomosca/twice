/**
 * The sections a page can show or hide: URLs, Local paths, Documents. Each
 * choice is for what comes later: that of the vault for new projects, that of a
 * project for its new Topics and Items. Those already there stay as they are,
 * unless the settings of the vault are asked to change them too (`existing.ts`).
 */
import { tr } from '../lib/i18n/tr'
import { parseJsonObject } from '../lib/vaultEntityConfig'
import { getProject, updateProject } from './projects'
import { countRows, oneRow, TABLE_OF, updateRow, write } from './rows'
import type { Owner } from './types'
import { getProjectConfig } from './vaultConfig'

export type Section = 'url' | 'path' | 'documents'

/** Where the choice is: of a project in its JSON, of a Topic or an Item in a column. */
export const CHOICE = {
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
  // Its Topics and Items without a choice keep what they show now.
  for (const table of ['topics', 'items']) {
    write(`UPDATE ${table} SET ${column} = :now WHERE project_id = :id AND ${column} IS NULL`, {
      now: getProjectConfig(project)[inProject],
      id,
    })
  }
  updateProject(id, {
    config_json: JSON.stringify({ ...parseJsonObject(project.config_json), [inProject]: on }),
  })
}

/** What is in a section, and turning it off would hide. */
export function countInSection({ kind, id }: Owner, section: Section): number {
  if (section !== 'documents') {
    return countRows(
      'entity_links WHERE owner_kind = :kind AND owner_id = :id AND link_kind = :section',
      { kind, id, section },
    )
  }
  return kind === 'project'
    ? countRows('project_documents WHERE project_id = :id', { id })
    : countRows('entity_documents WHERE owner_kind = :kind AND owner_id = :id', { kind, id })
}

/** The switches of the vault that hide something everywhere when turned off. */
export type HidingSwitch = 'topic_due_dates' | 'topic_priority'

/** How many Topics have what turning one off would hide. */
export function countBehindSwitch(key: HidingSwitch): number {
  return key === 'topic_due_dates'
    ? countRows('topics WHERE COALESCE(start_date, end_date, due_at) IS NOT NULL')
    : countRows('topics WHERE priority <> 2')
}
