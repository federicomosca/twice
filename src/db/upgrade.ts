/**
 * Brings a vault to the tables of this version (`schema.ts`).
 *
 * To change the tables: edit `schema.ts`, add one to `VAULT_VERSION` and, when
 * the saved data must change too, add a step to `STEPS`. Existing vaults get
 * new tables and columns by themselves.
 */
import type { Database, SqlJsStatic, SqlValue } from 'sql.js'
import { formatLocalStamp, parseStoredDate } from '../lib/formatDate'
import { tr } from '../lib/i18n/tr'
import { parseVaultEntityConfig } from '../lib/vaultEntityConfig'
import { renameOldNames } from './oldNames'
import { SCHEMA_SQL } from './schema'

/** Saved in each vault as `PRAGMA user_version`. */
const VAULT_VERSION = 3

/**
 * Changes to the data, by the version that needs them. They run on the tables of
 * `schema.ts`, so they use its names. Version 3 also renamed (see `oldNames.ts`).
 */
const STEPS: Record<number, (database: Database) => void> = {
  1: repairOfficeArrivals,
  2: convertFirstVersions,
  3: orderBookPages,
}

/** Create the tables, in a new vault. */
export function createTables(database: Database): void {
  database.run(SCHEMA_SQL)
  database.run(`PRAGMA user_version = ${VAULT_VERSION}`)
  database.run('PRAGMA foreign_keys = ON')
}

/**
 * Upgrade a saved vault; false when it is already up to date. All or nothing:
 * after an error the vault is as it was, and the error is thrown.
 */
export function upgradeVault(sql: SqlJsStatic, database: Database): boolean {
  const saved = Number(values(database, 'PRAGMA user_version')[0][0])
  if (saved > VAULT_VERSION) {
    throw new Error(tr('it was saved by a newer version of TWICE. Update the app to open it'))
  }
  const upgrade = saved < VAULT_VERSION
  if (upgrade) {
    // On, DROP TABLE would delete the rows that refer to the table.
    database.run('PRAGMA foreign_keys = OFF')
    database.run('BEGIN')
    try {
      // Before `alignTables`, which would add the new tables, empty.
      if (saved < 3) renameOldNames(database)
      convertPriorities(database)
      alignTables(sql, database)
      for (let version = saved + 1; version <= VAULT_VERSION; version++) {
        STEPS[version]?.(database)
      }
      database.run(`PRAGMA user_version = ${VAULT_VERSION}`)
      database.run('COMMIT')
    } catch (err) {
      database.run('ROLLBACK')
      throw err
    }
  }
  database.run('PRAGMA foreign_keys = ON')
  return upgrade
}

function values(database: Database, sql: string): SqlValue[][] {
  return database.exec(sql)[0]?.values ?? []
}

type Column = { name: string; type: string; notNull: boolean; fallback: SqlValue }

function columnsOf(database: Database, table: string): Column[] {
  return values(database, `PRAGMA table_info("${table}")`).map((row) => ({
    name: String(row[1]),
    type: String(row[2]),
    notNull: row[3] === 1,
    fallback: row[4],
  }))
}

/** Name and CREATE statement of each table. */
function tablesOf(database: Database): Map<string, string> {
  const rows = values(
    database,
    `SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`,
  )
  return new Map(rows.map(([name, sql]) => [String(name), String(sql)]))
}

/**
 * Give every table the columns and constraints of `schema.ts`. SQLite cannot
 * change a constraint, so a different table is built again and its rows copied.
 */
function alignTables(sql: SqlJsStatic, database: Database): void {
  const model = new sql.Database()
  model.run(SCHEMA_SQL)
  const definition = (create = '') => create.slice(create.indexOf('('))
  // The indexes of `schema.ts` are made again below, without the old ones.
  for (const [index] of values(
    database,
    `SELECT name FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL`,
  )) {
    database.run(`DROP INDEX "${index}"`)
  }
  const existing = tablesOf(database)
  for (const [table, create] of tablesOf(model)) {
    if (!existing.has(table)) continue
    if (definition(existing.get(table)) === definition(create)) continue
    rebuildTable(database, table, definition(create), columnsOf(model, table))
  }
  model.close()
  // The missing tables, and the indexes.
  database.run(SCHEMA_SQL)
}

function rebuildTable(
  database: Database,
  table: string,
  definition: string,
  wanted: Column[],
): void {
  const saved = columnsOf(database, table)
  const next = `${table}__new`
  database.run(`DROP TABLE IF EXISTS "${next}"`)
  database.run(`CREATE TABLE "${next}" ${definition}`)
  const copied = saved.map((column) => {
    const target = wanted.find((w) => w.name === column.name)
    // A column this version does not know stays, with its data.
    if (!target) database.run(`ALTER TABLE "${next}" ADD COLUMN "${column.name}" ${column.type}`)
    const hasFallback = target?.notNull && target.fallback !== null
    return {
      name: `"${column.name}"`,
      value: hasFallback ? `COALESCE("${column.name}", ${target.fallback})` : `"${column.name}"`,
    }
  })
  database.run(
    `INSERT INTO "${next}" (${copied.map((c) => c.name).join(', ')})
     SELECT ${copied.map((c) => c.value).join(', ')} FROM "${table}"`,
  )
  database.run(`DROP TABLE "${table}"`)
  database.run(`ALTER TABLE "${next}" RENAME TO "${table}"`)
}

/** Arrival times were shifted twice from local time to UTC. */
function repairOfficeArrivals(database: Database): void {
  const toLocal = (stored: string) => {
    const date = parseStoredDate(stored)
    return date ? formatLocalStamp(date) : stored
  }
  for (const [day, arrivedAt] of values(database, 'SELECT day, arrived_at FROM office_days')) {
    database.run('UPDATE office_days SET arrived_at = ? WHERE day = ?', [
      toLocal(toLocal(String(arrivedAt))),
      day,
    ])
  }
}

/** The pages of a book had no order of their own: the oldest comes first. */
function orderBookPages(database: Database): void {
  database.run(
    `UPDATE book_pages SET sort_order = (
       SELECT COUNT(*) FROM book_pages p
       WHERE p.book_id = book_pages.book_id
         AND (p.created_at, p.rowid) < (book_pages.created_at, book_pages.rowid)
     ) WHERE book_id IS NOT NULL`,
  )
}

/* ---------- Version 2: everything saved up to 3.1.1 ---------- */

const CALENDAR_DAY = `[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]`

/**
 * Up to 3.1.1 each conversion left its own mark in `schema_flags`, instead of a
 * number for the whole vault. A vault can miss any of them.
 */
const OLD_STEPS: Record<string, (database: Database) => void> = {
  projects_account_optional_v1: (db) => {
    db.run(`UPDATE projects SET account_id = NULL WHERE account_id = ''`)
  },
  // The repository of a project became the first of its URLs.
  gitlab_url_to_entity_links_v1: (db) => {
    db.run(`
      INSERT INTO entity_links (id, owner_kind, owner_id, link_kind, value, created_at)
      SELECT 'lnk-mig-' || id, 'project', id, 'url', TRIM(gitlab_url), created_at
      FROM projects
      WHERE TRIM(COALESCE(gitlab_url, '')) != ''
        AND id NOT IN (
          SELECT owner_id FROM entity_links WHERE owner_kind = 'project' AND link_kind = 'url'
        )`)
  },
  // A day became the first moment of that day.
  calendar_datetime_v1: (db) => {
    for (const [table, columns] of [
      ['projects', ['start_date', 'end_date']],
      ['topics', ['start_date', 'end_date', 'due_at']],
      ['items', ['start_date', 'end_date', 'due_at']],
    ] as const) {
      for (const column of columns) {
        db.run(
          `UPDATE ${table} SET ${column} = ${column} || 'T00:00:00'
           WHERE ${column} GLOB '????-??-??'`,
        )
      }
    }
  },
  // Hot projects were in order of name.
  project_hot_sort_order_v1: (db) => {
    const hot = values(
      db,
      `SELECT id FROM projects WHERE hot != 0 AND archived = 0
       ORDER BY name COLLATE NOCASE, id`,
    )
    hot.forEach(([id], order) =>
      db.run('UPDATE projects SET hot_sort_order = ? WHERE id = ?', [order, id]),
    )
  },
  // Only a note with a day in its title is a Daily Note.
  notes_kind_quick_v1: (db) => {
    const daily = `(title GLOB '${CALENDAR_DAY} Daily Note' OR title GLOB '${CALENDAR_DAY} Quick Note')`
    db.run(`UPDATE notes SET kind = 'quick' WHERE kind = 'daily' AND NOT ${daily}`)
    db.run(`UPDATE notes SET kind = 'daily' WHERE ${daily}`)
  },
  // Topics had no stage: take the most advanced of their Items.
  template_dims_free_text_v1: (db) => {
    const rank = `CASE stage WHEN 'production' THEN 4 WHEN 'testing' THEN 3
      WHEN 'development' THEN 2 WHEN 'think' THEN 1 END`
    db.run(
      `UPDATE topics SET stage = (
         SELECT stage FROM items WHERE topic_id = topics.id AND ${rank} IS NOT NULL
         ORDER BY ${rank} DESC LIMIT 1
       ) WHERE COALESCE(stage, '') = ''`,
    )
  },
  // The time of an Item also counts for its Topic.
  time_entries_item_tema_stamp_v1: (db) => {
    db.run(
      `UPDATE time_entries
       SET topic_id = (SELECT NULLIF(topic_id, '') FROM items WHERE id = time_entries.item_id)
       WHERE item_id IS NOT NULL AND COALESCE(topic_id, '') = ''`,
    )
  },
  // The names of stages, types and statuses came from a template.
  workspace_entity_config_v1: (db) => {
    const [template] = values(
      db,
      `SELECT t.config_json FROM vault_settings s
       JOIN project_templates t ON t.id = s.default_project_template_id
       WHERE s.entity_config_json = ''`,
    )
    if (!template) return
    const config = parseVaultEntityConfig(String(template[0]))
    db.run('UPDATE vault_settings SET entity_config_json = ?', [JSON.stringify(config)])
  },
  // 1.2.1 wrote the end of an Item as its due date.
  item_end_date_split_v1: (db) => {
    db.run(
      `UPDATE items SET end_date = due_at, due_at = NULL
       WHERE status = 'done' AND COALESCE(end_date, '') = '' AND COALESCE(due_at, '') != ''`,
    )
    db.run(
      `UPDATE topics SET end_date = (SELECT MAX(end_date) FROM items WHERE topic_id = topics.id)
       WHERE COALESCE(end_date, '') = ''
         AND NOT EXISTS (SELECT 1 FROM items WHERE topic_id = topics.id AND status != 'done')`,
    )
  },
}

const PRIORITY_STEP = 'item_priority_123'

function doneSteps(database: Database): SqlValue[] {
  if (!tablesOf(database).has('schema_flags')) return []
  return values(database, `SELECT key FROM schema_flags WHERE value = '1'`).flat()
}

/**
 * Now 1 is the top priority, 2 the default and 3 the lowest. The first versions
 * had a yes or no, then for a short time 0, 1 and 2 from the lowest. The old
 * column tells which, so this comes before `alignTables`.
 */
function convertPriorities(database: Database): void {
  if (doneSteps(database).includes(PRIORITY_STEP)) return
  const columns = columnsOf(database, 'items')
  const priority = columns.find((c) => c.name === 'priority')
  if (priority) {
    const zeros = values(database, 'SELECT 1 FROM items WHERE priority = 0 LIMIT 1')
    if (priority.fallback !== '0' && !zeros.length) return
    database.run('UPDATE items SET priority = 3 - priority WHERE priority IN (0, 1, 2)')
  } else if (columns.some((c) => c.name === 'top_priority')) {
    database.run('ALTER TABLE items RENAME COLUMN top_priority TO priority')
    database.run('UPDATE items SET priority = CASE WHEN priority != 0 THEN 1 ELSE 2 END')
  }
}

function convertFirstVersions(database: Database): void {
  const done = doneSteps(database)
  for (const [key, step] of Object.entries(OLD_STEPS)) {
    if (!done.includes(key)) step(database)
  }
  database.run(`UPDATE topics SET updated_at = created_at WHERE updated_at = ''`)
  // Without a config, these types had no phases on the Progress tile.
  database.run(
    `UPDATE projects SET config_json = '{"progress_phases":false}'
     WHERE config_json = '' AND project_type NOT IN ('software_dev', 'crm_delivery')`,
  )
}
