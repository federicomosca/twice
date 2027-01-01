/** A vault already saved must open in this version with everything in it. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { beforeEach, test } from 'node:test'
import initSqlJs, { type Database } from 'sql.js'
import { backups, disk, launch, resetDesktop } from '../test/fakeDesktop.ts'
import { createTables, upgradeVault } from './upgrade.ts'

const SQL = await initSqlJs()
const NEXT_VERSION = 8

type Row = Record<string, unknown>

function rows(db: Database, sql: string): Row[] {
  const [result] = db.exec(sql)
  if (!result) return []
  return result.values.map((values) =>
    Object.fromEntries(result.columns.map((column, i) => [column, values[i]])),
  )
}

const tables = (db: Database) =>
  rows(db, `SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`).map((r) => String(r.name))

const columns = (db: Database, table: string) =>
  rows(db, `PRAGMA table_info(${table})`).map((r) => String(r.name))

/** Every row of every table. */
const everything = (db: Database) =>
  Object.fromEntries(tables(db).map((table) => [table, rows(db, `SELECT * FROM ${table} ORDER BY rowid`)]))

/** A vault of a version, the last one by default, then changed with `sql`. */
function saved(sql = '', version = 7): Database {
  const db = new SQL.Database()
  db.run(readFileSync(new URL(`../test/samples/v${version}.sql`, import.meta.url), 'utf8'))
  db.run(sql)
  return db
}

const toBase64 = (db: Database) => Buffer.from(db.export()).toString('base64')

async function openCurrent(): Promise<Database> {
  const client = await launch()
  await client.openDatabase()
  await client.flushPersist()
  return client.getDatabase()
}

/** Older vaults did not have it in these tables: it must be off in every row. */
const withoutNotesChoice = (all: Record<string, Row[]>, without = ['items', 'topics']) => ({
  ...all,
  ...Object.fromEntries(
    without.map((table) => [
      table,
      all[table].map(({ dashboard_notes, ...row }) => (assert.equal(dashboard_notes, 0), row)),
    ]),
  ),
})

beforeEach(resetDesktop)

test('a saved vault opens with every row and value, and no copy is needed', async () => {
  const before = everything(saved())
  disk.set('default', toBase64(saved()))
  assert.deepEqual(everything(await openCurrent()), before)
  assert.deepEqual(everything(await openCurrent()), before)
  assert.equal(backups.size, 0)
})

test('a vault of version 4 gets the appointments and keeps the rest, with a copy of before', async () => {
  const before = everything(saved('', 4))
  disk.set('default', toBase64(saved('', 4)))
  const { appointments, ...rest } = everything(await openCurrent())
  assert.deepEqual(appointments, [])
  assert.deepEqual(withoutNotesChoice(rest), before)
  assert.equal(backups.size, 1)
})

test('a vault of version 5 keeps people, assignments and what was hidden; no note is shown', async () => {
  const old = () =>
    saved(
      `INSERT INTO people (id, name, email, role, is_me, sort_order) VALUES ('u2', 'Bruno', 'b@example.com', 'PM', 0, 1);
       INSERT INTO assignments (owner_kind, owner_id, person_id) VALUES ('item', 'i2', 'u2'), ('item', 'i3', '');
       UPDATE items SET dashboard_hidden = 1 WHERE id = 'i2';
       UPDATE topics SET dashboard_hidden = 1`,
      5,
    )
  const before = everything(old())
  disk.set('default', toBase64(old()))
  assert.deepEqual(withoutNotesChoice(everything(await openCurrent())), before)
  assert.equal(before.assignments.length, 4)
  assert.equal(backups.size, 1)
})

test('a vault of version 6 keeps the notes shown of the Items, and shows none of the Topics', async () => {
  const before = everything(saved('', 6))
  disk.set('default', toBase64(saved('', 6)))
  assert.deepEqual(withoutNotesChoice(everything(await openCurrent()), ['topics']), before)
  assert.ok(before.items.some((item) => item.dashboard_notes === 1))
  assert.equal(backups.size, 1)
})

// When it fails, `schema.ts` changed and VAULT_VERSION did not: raise it, and save
// here a vault of the new version too.
test('a saved vault has all the tables and columns of a new one', () => {
  const [old, fresh] = [saved(), new SQL.Database()]
  createTables(fresh)
  for (const table of tables(fresh)) {
    const known = columns(old, table)
    assert.deepEqual(columns(fresh, table).filter((column) => !known.includes(column)), [], table)
  }
})

for (const version of [0, 3, 999]) {
  test(`a vault of version ${version} is refused, and stays as it was`, async () => {
    const content = toBase64(saved(`PRAGMA user_version = ${version}`))
    disk.set('default', content)
    const client = await launch()
    await assert.rejects(client.openDatabase(), version > 7 ? /newer version/ : /no longer supported/)
    client.persistDatabase()
    await client.flushPersist()
    assert.equal(disk.get('default'), content)
    assert.equal(backups.size, 0)
  })
}

test('a file of a version no longer supported is not imported, and the open vault stays', async () => {
  const client = await launch()
  await client.openDatabase('other')
  client.insertRow('accounts', { name: 'mine', created_at: '2026' })
  await assert.rejects(
    client.importVault({ text: toBase64(saved('PRAGMA user_version = 3')) }),
    /no longer supported/,
  )
  assert.equal(client.countRows(`accounts WHERE name = 'mine'`), 1)
})

test('the next version adds what is missing and keeps the rest', () => {
  const db = saved(`
    ALTER TABLE items DROP COLUMN to_release;
    ALTER TABLE items ADD COLUMN mood TEXT;
    UPDATE items SET mood = 'good';
    DROP TABLE people;`)
  const before = everything(db)
  assert.equal(upgradeVault(SQL, db, NEXT_VERSION), true)
  assert.equal(rows(db, 'PRAGMA user_version')[0].user_version, NEXT_VERSION)
  const after = everything(db)
  assert.deepEqual(after.people, [])
  assert.deepEqual(after.items.map(({ to_release, ...item }) => (assert.equal(to_release, 0), item)), before.items)
  for (const table of Object.keys(before)) {
    if (table !== 'items') assert.deepEqual(after[table], before[table], table)
  }
  assert.deepEqual(rows(db, 'PRAGMA foreign_key_check'), [])
  assert.equal(upgradeVault(SQL, db, NEXT_VERSION), false)
})

test('an upgrade that fails leaves the vault as it was', () => {
  // The view is in the way of the table that the upgrade builds.
  const db = saved('ALTER TABLE items DROP COLUMN to_release; CREATE VIEW items__new AS SELECT 1')
  const before = everything(db)
  assert.throws(() => upgradeVault(SQL, db, NEXT_VERSION))
  assert.equal(rows(db, 'PRAGMA user_version')[0].user_version, 7)
  assert.deepEqual(everything(db), before)
})

test('the pages without a book go in one of their own, once', async () => {
  disk.set('default', toBase64(saved(`INSERT INTO book_pages (id, title, body, book_id, created_at, updated_at) VALUES
    ('a', 'Older', 'text', NULL, '2026-03-01T09:00:00', '2026-03-01T09:00:00'),
    ('b', 'Of a book that is gone', '', 'gone', '2026-03-02T09:00:00', '2026-03-02T09:00:00')`)))
  const inOther = `SELECT p.id, p.body, p.sort_order FROM book_pages p
    JOIN books b ON b.id = p.book_id WHERE b.title = 'Other pages' ORDER BY p.sort_order`
  const expected = [
    { id: 'a', body: 'text', sort_order: 0 },
    { id: 'b', body: '', sort_order: 1 },
  ]
  assert.deepEqual(rows(await openCurrent(), inOther), expected)
  // The others stay where they were, and a second time changes nothing.
  const again = await openCurrent()
  assert.deepEqual(rows(again, inOther), expected)
  assert.deepEqual(rows(again, `SELECT id FROM book_pages WHERE book_id = 'b1' ORDER BY id`), [{ id: 'l1' }, { id: 'l2' }])
  assert.equal(rows(again, 'SELECT id FROM books').length, 2)
})
