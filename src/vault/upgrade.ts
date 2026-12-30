/**
 * Brings a vault to the tables of this version (`schema.ts`).
 *
 * To change the tables: edit `schema.ts` and add one to `VAULT_VERSION`. Existing
 * vaults get new tables and columns by themselves. Only when the saved data must
 * change too, add a step to `STEPS`.
 */
import type { Database, SqlJsStatic, SqlValue } from 'sql.js'
import { SCHEMA_SQL } from '../db/schema'
import { VaultVersionError } from '../lib/errors'
import { nowIso } from '../lib/formatDate'
import { tr } from '../lib/i18n/tr'

/** Saved in each vault as `PRAGMA user_version`. */
const VAULT_VERSION = 4

/** The first version that this one can open: the vaults of 4.0.0. */
const OLDEST_VERSION = 4

/** What each version changes in the data already saved, on the tables of `schema.ts`. */
const STEPS: Record<number, (database: Database) => void> = {}

/** Create the tables, in a new vault. */
export function createTables(database: Database): void {
  database.run(SCHEMA_SQL)
  database.run(`PRAGMA user_version = ${VAULT_VERSION}`)
  database.run('PRAGMA foreign_keys = ON')
}

/**
 * Upgrade a saved vault; false when it is already up to date. All or nothing:
 * after an error the vault is as it was, and the error is thrown. Only the tests
 * give another `version`.
 */
export function upgradeVault(
  sql: SqlJsStatic,
  database: Database,
  version = VAULT_VERSION,
): boolean {
  const saved = Number(values(database, 'PRAGMA user_version')[0][0])
  if (saved > version) {
    throw new VaultVersionError(tr('it was saved by a newer version of TWICE. Update the app to open it'))
  }
  if (saved < OLDEST_VERSION) {
    throw new VaultVersionError(tr('it was saved by a version of TWICE before 4.0. Open it with version 4.2.2 first, then with this one'))
  }
  const upgrade = saved < version
  if (upgrade) {
    // On, DROP TABLE would delete the rows that refer to the table.
    database.run('PRAGMA foreign_keys = OFF')
    database.run('BEGIN')
    try {
      alignTables(sql, database)
      for (let next = saved + 1; next <= version; next++) STEPS[next]?.(database)
      database.run(`PRAGMA user_version = ${version}`)
      database.run('COMMIT')
    } catch (err) {
      database.run('ROLLBACK')
      throw err
    }
    // The room of what was changed or taken away.
    database.run('VACUUM')
  }
  database.run('PRAGMA foreign_keys = ON')
  giveEveryPageABook(database)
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

/**
 * Up to 4.0.0 a page could have no book. Those left go in one of their own, an
 * ordinary book. Not a step: 4.0.0 can still make some in the same vault, so it
 * runs each time a vault is opened, and does nothing when there are none.
 */
function giveEveryPageABook(database: Database): void {
  const loose = 'book_id IS NULL OR book_id NOT IN (SELECT id FROM books)'
  const pages = values(
    database,
    `SELECT id FROM book_pages WHERE ${loose} ORDER BY sort_order, created_at, rowid`,
  )
  if (pages.length === 0) return
  const title = tr('Other pages')
  const [saved] = database.exec('SELECT id FROM books WHERE title = ?', [title])
  const book = saved?.values[0][0] ?? crypto.randomUUID()
  if (!saved) {
    const now = nowIso()
    database.run('INSERT INTO books (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)', [book, title, now, now])
  }
  for (const [page] of pages) {
    database.run(
      `UPDATE book_pages SET book_id = :book, chapter_id = NULL, sort_order = (
         SELECT COALESCE(MAX(sort_order) + 1, 0) FROM book_pages WHERE book_id = :book AND chapter_id IS NULL
       ) WHERE id = :page`,
      { ':book': book, ':page': page },
    )
  }
}
