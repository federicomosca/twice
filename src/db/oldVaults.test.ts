/** Vaults saved by old versions must open in this one with everything in them. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { beforeEach, test } from 'node:test'
import initSqlJs, { type Database } from 'sql.js'
import { backups, disk, launch, resetDesktop } from '../test/fakeDesktop.ts'

const SQL = await initSqlJs()

type Row = Record<string, unknown>

function rows(db: Database, sql: string): Row[] {
  const [result] = db.exec(sql)
  if (!result) return []
  return result.values.map((values) =>
    Object.fromEntries(result.columns.map((column, i) => [column, values[i]])),
  )
}

const tables = (db: Database) =>
  rows(
    db,
    `SELECT name FROM sqlite_master
     WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`,
  ).map((r) => String(r.name))

const columns = (db: Database, table: string) =>
  rows(db, `PRAGMA table_info(${table})`)
    .map((r) => String(r.name))
    .sort()

function openOld(version: string): Database {
  const db = new SQL.Database()
  db.run(readFileSync(new URL(`../test/oldVaults/${version}.sql`, import.meta.url), 'utf8'))
  return db
}

const toBase64 = (db: Database) => Buffer.from(db.export()).toString('base64')

async function openCurrent(): Promise<Database> {
  const client = await launch()
  await client.openDatabase()
  await client.flushPersist()
  return client.getDatabase()
}

beforeEach(resetDesktop)

/** Tables holding what the user wrote; the others hold settings and defaults. */
const USER_TABLES = [
  'accounts', 'projects', 'temi', 'items', 'time_entries', 'notes', 'lessons',
  'books', 'sals', 'sal_entries', 'entity_links', 'item_relations', 'people',
  'assignments', 'project_documents', 'note_documents',
]

/** Later versions write a day as its first moment: the same date. */
const sameDay = (row: Row): Row =>
  Object.fromEntries(
    Object.entries(row).map(([column, value]) => [
      column,
      typeof value === 'string' ? value.replace(/T00:00:00$/, '') : value,
    ]),
  )

/** What an upgrade changes on purpose, as the change to expect in the old data. */
const CONVERTED: Record<string, string> = {
  // A daily note without a day in its title is a Quick Note.
  '0.1.0': `UPDATE notes SET kind = 'quick' WHERE id = 'n1'`,
  // The time of an Item also counts for its Topic.
  '1.0.0': `UPDATE time_entries SET tema_id = 't1' WHERE id = 'e1'`,
}

// When `v2` fails here, `schema.ts` changed and VAULT_VERSION did not. Raise it,
// and save here a vault of the new version too.
for (const version of ['0.1.0', '1.0.0', '2.0.0', '2.5.0', '3.1.1', 'v2']) {
  test(`a ${version} vault keeps every row and value`, async () => {
    const old = openOld(version)
    disk.set('default', toBase64(old))
    const now = await openCurrent()
    // The old tables may not allow the new value.
    old.run(`PRAGMA ignore_check_constraints = 1; ${CONVERTED[version] ?? ''}`)
    for (const table of USER_TABLES.filter((t) => tables(old).includes(t))) {
      const kept = columns(old, table).filter((c) => columns(now, table).includes(c))
      const query = `SELECT ${kept.join(', ')} FROM ${table} ORDER BY 1, 2`
      assert.deepEqual(rows(now, query).map(sameDay), rows(old, query), table)
    }
  })

  test(`a ${version} vault ends up like a new one`, async () => {
    disk.set('default', toBase64(openOld(version)))
    const upgraded = await openCurrent()
    await resetDesktop()
    const client = await launch()
    await client.openDatabase()
    client.startFirstVault(false)
    const fresh = client.getDatabase()
    assert.deepEqual(tables(upgraded), tables(fresh))
    for (const table of tables(fresh)) {
      assert.deepEqual(columns(upgraded, table), columns(fresh, table), table)
    }
  })

  test(`a ${version} vault does not change when opened again`, async () => {
    disk.set('default', toBase64(openOld(version)))
    const first = await openCurrent()
    const second = await openCurrent()
    assert.deepEqual(tables(second), tables(first))
    for (const table of tables(first)) {
      const query = `SELECT * FROM ${table} ORDER BY 1, 2`
      assert.deepEqual(rows(second, query), rows(first, query), table)
    }
  })
}

test('an old vault is set aside as it was, once', async () => {
  const old = toBase64(openOld('2.5.0'))
  disk.set('default', old)
  await openCurrent()
  assert.deepEqual([...backups.values()], [old])
  assert.match([...backups.keys()][0], /^twice\.vault\.default\.sqlite\.v5-\d{4}-\d\d-\d\d-\d{6}\.b64$/)
  await openCurrent()
  assert.equal(backups.size, 1)
})

test('an upgrade that fails leaves the saved vault as it was', async () => {
  const old = openOld('1.0.0')
  // In the way of the table that the upgrade builds.
  old.run('CREATE VIEW temi__new AS SELECT 1')
  const saved = toBase64(old)
  disk.set('default', saved)
  await assert.rejects(openCurrent())
  assert.equal(disk.get('default'), saved)
})

test('a column of a newer version stays, with its data', async () => {
  const other = openOld('3.1.1')
  other.run(`ALTER TABLE items ADD COLUMN mood TEXT; UPDATE items SET mood = 'good'`)
  disk.set('default', toBase64(other))
  const [item] = rows(await openCurrent(), 'SELECT mood FROM items LIMIT 1')
  assert.deepEqual(item, { mood: 'good' })
})

test('the “top priority” of the first versions becomes a level', async () => {
  disk.set('default', toBase64(openOld('0.1.0')))
  assert.deepEqual(
    rows(await openCurrent(), `SELECT id, priority FROM items ORDER BY id`),
    [
      { id: 'i1', priority: 1 },
      { id: 'i2', priority: 2 },
      { id: 'i3', priority: 2 },
    ],
  )
})
