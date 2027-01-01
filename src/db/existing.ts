/**
 * The settings that decide how new records start can change those already there
 * too, when asked: the choices made one by one are then lost.
 */
import { parseJsonObject, type VaultEntityConfig } from '../lib/vaultEntityConfig'
import { allRows, countRows, write } from './rows'
import { CHOICE } from './sections'
import { getProjectConfig, type HasChoices } from './vaultConfig'

type Table = 'projects' | 'topics' | 'items'

/** Where the records keep what these settings start them with. */
const COLUMNS = {
  dashboard_hide_new: { column: 'dashboard_hidden', tables: ['topics', 'items'] },
  dashboard_show_notes: { column: 'dashboard_notes', tables: ['topics', 'items'] },
} as const satisfies Partial<Record<keyof VaultEntityConfig, { column: string; tables: Table[] }>>

type SectionSetting = (typeof CHOICE)[keyof typeof CHOICE]['inProject']
export type StartSetting = keyof typeof COLUMNS | SectionSetting
export type Existing = Record<Table, number>

const SECTIONS = Object.values(CHOICE)
const sectionOf = (key: StartSetting) => SECTIONS.find(({ inProject }) => inProject === key)
const listProjects = () => allRows<HasChoices>('SELECT id, config_json FROM projects')

/** How many records differ from `on`, and would change. */
export function countExisting(key: StartSetting, on: boolean): Existing {
  const found: Existing = { projects: 0, topics: 0, items: 0 }
  const section = sectionOf(key)
  if (!section) {
    const { column, tables } = COLUMNS[key as keyof typeof COLUMNS]
    for (const table of tables) found[table] = countRows(`${table} WHERE ${column} <> :on`, { on })
    return found
  }
  for (const project of listProjects()) {
    const shown = getProjectConfig(project)[section.inProject]
    if (shown !== on) found.projects++
    for (const table of ['topics', 'items'] as const) {
      // Without a choice of their own they are as their project.
      found[table] += countRows(
        `${table} WHERE project_id = :id AND COALESCE(${section.column}, :shown) <> :on`,
        { id: project.id, shown, on },
      )
    }
  }
  return found
}

/** Give `on` to every record. */
export function applyToExisting(key: StartSetting, on: boolean): void {
  const section = sectionOf(key)
  if (!section) {
    const { column, tables } = COLUMNS[key as keyof typeof COLUMNS]
    for (const table of tables) write(`UPDATE ${table} SET ${column} = :on`, { on })
    return
  }
  for (const { id, config_json } of listProjects()) {
    write('UPDATE projects SET config_json = :json WHERE id = :id', {
      id,
      json: JSON.stringify({ ...parseJsonObject(config_json), [section.inProject]: on }),
    })
  }
  for (const table of ['topics', 'items']) write(`UPDATE ${table} SET ${section.column} = :on`, { on })
}

/** A setting just changed, and the records that are not like it. */
export type ExistingChange = { key: StartSetting; on: boolean; count: Existing }

/** Of the settings changed, those with records to update. */
export const changesToExisting = (changed: Pick<ExistingChange, 'key' | 'on'>[]): ExistingChange[] =>
  changed
    .map((change) => ({ ...change, count: countExisting(change.key, change.on) }))
    .filter(({ count }) => Object.values(count).some((n) => n > 0))
