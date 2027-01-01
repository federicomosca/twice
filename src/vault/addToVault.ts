/**
 * Adds the records of another vault to the open one. What is already here stays
 * as it is, and so do the choices of the open vault. All or nothing.
 */
import type { Database } from 'sql.js'
import { DOCUMENT_TABLES } from '../db/documents'
import { allRows, nextPlace, oneRow, type Row, write } from '../db/rows'
import { TEXTS } from '../db/texts'
import { DAILY_TITLE } from '../db/notes'
import { getVaultEntityConfig, projectChoices, updateVaultEntityConfig } from '../db/vaultConfig'
import {
  parseJsonObject,
  parseProjectOverrides,
  parseVaultEntityConfig,
  type VaultEntityConfig,
} from '../lib/vaultEntityConfig'
import { getDatabase } from './current'

/** They say nothing about the work: a vault with only these is empty. */
const NOT_RECORDS = ['vault_settings', 'files', 'activity_events']

const tables = () =>
  allRows<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid`,
  ).map(({ name }) => name)

/** Whether an import would take the place of something. */
export const vaultHasRecords = (): boolean =>
  tables().some((table) => !NOT_RECORDS.includes(table) && oneRow(`SELECT 1 FROM ${table} LIMIT 1`))

/** How many records were added, by table. */
export type Added = Record<string, number>

export function addToVault(from: Database): Added {
  const database = getDatabase()
  database.run('BEGIN')
  try {
    // A row can come before the one it refers to: they are checked at the end.
    database.run('PRAGMA defer_foreign_keys = ON')
    const added = addRows(from)
    database.run('COMMIT')
    return added
  } catch (err) {
    database.run('ROLLBACK')
    throw err
  }
}

function rowsOf(database: Database, sql: string): Row[] {
  const statement = database.prepare(sql)
  const rows: Row[] = []
  while (statement.step()) rows.push(statement.getAsObject())
  statement.free()
  return rows
}

/** The columns that refer to a row of `sameRecords`. */
const REFERS = ['account_id', 'person_id', 'note_id', 'progress_report_id']

/** What a row is inside of, when that decides another of its columns too. */
const INSIDE: Record<string, [column: string, parents: string, decided: string]> = {
  items: ['topic_id', 'topics', 'project_id'],
  book_pages: ['chapter_id', 'book_chapters', 'book_id'],
}

const USED_FILES = DOCUMENT_TABLES.map((table) => `SELECT file_id FROM ${table}`).join(' UNION ')

function addRows(from: Database): Added {
  const same = sameRecords(from)
  const config = parseVaultEntityConfig(
    String(rowsOf(from, 'SELECT entity_config_json AS json FROM vault_settings')[0]?.json ?? ''),
  )
  const lastChange = String(
    rowsOf(from, 'SELECT MAX(at) AS at FROM (SELECT MAX(updated_at) AS at FROM items UNION SELECT MAX(updated_at) FROM notes)')[0].at ?? '',
  )
  const nextHot = nextPlace('projects WHERE hot = 1', {}, 'hot_sort_order')
  const hasMe = oneRow('SELECT 1 FROM people WHERE is_me = 1') !== null
  const ownersHere = new Set(
    allRows<{ id: string }>('SELECT id FROM topics UNION SELECT id FROM items').map(({ id }) => id),
  )
  const added: Added = {}

  /** The row as it goes in the open vault; null when it stays out. */
  const adapted = (table: string, saved: Row): Row | null => {
    const row = { ...saved }
    for (const column of REFERS) {
      row[column] = same.get(String(row[column])) ?? row[column]
    }
    const text = TEXTS[table as keyof typeof TEXTS]
    if (text) {
      for (const [id, here] of same) row[text] = String(row[text]).replaceAll(`/${id})`, `/${here})`)
    }
    const inside = INSIDE[table]
    if (inside && row[inside[0]]) {
      const [column, parents, decided] = inside
      // The parent can have been moved here since the two vaults were the same.
      row[decided] = oneRow(`SELECT ${decided} FROM ${parents} WHERE id = :id`, { id: row[column] })?.[decided] ?? row[decided]
    }
    switch (table) {
      case 'projects':
        row.config_json = choicesShown(String(row.config_json), config)
        if (row.hot) row.hot_sort_order = Number(row.hot_sort_order) + nextHot
        break
      case 'people':
        if (hasMe) row.is_me = 0
        break
      case 'assignments':
        // Who works on what is already here does not change.
        if (ownersHere.has(String(row.owner_id))) return null
        break
      case 'item_relations':
        // Two Items have one relation, whichever comes first.
        if (oneRow('SELECT 1 FROM item_relations WHERE item_a_id = :b AND item_b_id = :a', { a: row.item_a_id, b: row.item_b_id })) return null
        break
      case 'time_entries':
        // A timer left running there would go on here: it ends with the last change.
        if (!row.ended_at) row.ended_at = lastChange > String(row.started_at) ? lastChange : row.started_at
        break
      case 'files':
        row.deleted_on = null
        break
    }
    return row
  }

  for (const table of tables()) {
    if (table === 'vault_settings') continue
    const columns = allRows<{ name: string }>(`SELECT name FROM pragma_table_info('${table}')`).map(({ name }) => name)
    const insert = getDatabase().prepare(
      // Only what is already here is skipped: any other error stops everything.
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map((c) => `:${c}`).join(', ')})
       ON CONFLICT DO NOTHING`,
    )
    try {
      const only = table === 'files' ? ` WHERE id IN (${USED_FILES})` : ''
      for (const saved of rowsOf(from, `SELECT * FROM ${table}${only}`)) {
        if (same.has(String(saved.id))) {
          addText(table, same.get(String(saved.id))!, saved)
          continue
        }
        const row = adapted(table, saved)
        if (!row) continue
        insert.run(Object.fromEntries(columns.map((c) => [`:${c}`, row[c] ?? null])))
        if (getDatabase().getRowsModified() > 0) added[table] = (added[table] ?? 0) + 1
      }
    } finally {
      insert.free()
    }
  }
  write(`UPDATE files SET deleted_on = NULL WHERE id IN (${USED_FILES})`)
  nameCustomOnes(config)
  return added
}

/**
 * The records that there can be only one of, by the id they have there, with the
 * id of the one here: accounts with the same name, people with the same name,
 * Daily Notes and Progress of the same day.
 */
function sameRecords(from: Database): Map<string, string> {
  const same = new Map<string, string>()
  const match = (sql: string, isOne: (key: string) => boolean = () => true) => {
    const here = new Map(allRows<{ id: string; key: string }>(sql).map(({ id, key }) => [key, id]))
    const ids = new Set(here.values())
    for (const { id, key } of rowsOf(from, sql)) {
      const found = here.get(String(key))
      if (found && !ids.has(String(id)) && isOne(String(key))) same.set(String(id), found)
    }
  }
  match('SELECT id, name AS key FROM accounts')
  match('SELECT id, lower(trim(name)) AS key FROM people')
  match('SELECT id, day AS key FROM progress_reports')
  match('SELECT id, title AS key FROM notes', (title) => DAILY_TITLE.test(title))
  return same
}

/** What is written in a record that is already here under another id goes after its own text. */
function addText(table: string, id: string, saved: Row): void {
  const column = TEXTS[table as keyof typeof TEXTS]
  const text = column ? String(saved[column]).trim() : ''
  if (!text) return
  write(
    `UPDATE ${table} SET ${column} = CASE WHEN trim(${column}) = '' THEN :text ELSE ${column} || :gap || :text END
     WHERE id = :id AND instr(${column}, :text) = 0`,
    { id, text, gap: '\n\n' },
  )
}

/** A project keeps showing the sections it showed in its vault. */
const choicesShown = (json: string, config: VaultEntityConfig) =>
  JSON.stringify({ ...parseJsonObject(json), ...projectChoices({ ...config, ...parseProjectOverrides(json) }) })

/** The custom stage and type, when the open vault has none of its own. */
function nameCustomOnes({ custom_stage, custom_type }: VaultEntityConfig): void {
  const here = getVaultEntityConfig()
  updateVaultEntityConfig({
    custom_stage: here.custom_stage || custom_stage,
    custom_type: here.custom_type || custom_type,
  })
}
