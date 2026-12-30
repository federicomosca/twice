/**
 * Brings a vault to the tables of this version (`schema.ts`).
 *
 * To change the tables: edit `schema.ts` and add one to `VAULT_VERSION`. Existing
 * vaults get new tables and columns by themselves. Only when the saved data must
 * change too, add a step to `oldVersions/vaultSteps.ts`.
 */
import type { Database, SqlJsStatic, SqlValue } from 'sql.js'
import { SCHEMA_SQL } from '../db/schema'
import { tr } from '../lib/i18n/tr'
import { STEPS, giveEveryPageABook, prepareOldVault } from '../oldVersions/vaultSteps'

/** Saved in each vault as `PRAGMA user_version`. */
const VAULT_VERSION = 4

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
      prepareOldVault(database, saved)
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
