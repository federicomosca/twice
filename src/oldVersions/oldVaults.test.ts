/** Vaults saved by old versions must open in this one with everything in them. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { beforeEach, test } from 'node:test'
import initSqlJs, { type Database } from 'sql.js'
import { parseVaultEntityConfig } from '../lib/vaultEntityConfig.ts'
import { backups, disk, launch, resetDesktop } from '../test/fakeDesktop.ts'
import { giveEveryPageABook } from './vaultSteps.ts'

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
  db.run(readFileSync(new URL(`./samples/${version}.sql`, import.meta.url), 'utf8'))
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

/**
 * Tables holding what the user wrote; the others hold settings and defaults.
 * With the name they had up to 3.2.0, when it was another.
 */
const USER_TABLES: Record<string, string> = {
  accounts: 'accounts', projects: 'projects', topics: 'temi', items: 'items',
  time_entries: 'time_entries', notes: 'notes', books: 'books', book_pages: 'lessons',
  progress_reports: 'sals', progress_entries: 'sal_entries', entity_links: 'entity_links',
  item_relations: 'item_relations', people: 'people', assignments: 'assignments',
  project_documents: 'project_documents', note_documents: 'note_documents',
  book_chapters: 'book_chapters', book_page_links: 'book_page_links',
  book_page_documents: 'book_page_documents', knowledge_pages: 'manual_pages',
  knowledge_page_topics: 'manual_page_topics', knowledge_fields: 'manual_fields',
  files: 'files',
}

/** Kept elsewhere: the priority of an Item, and what is inside a document (see below). */
const MOVED_COLUMNS = ['top_priority', 'content_b64']

/** What is inside the documents of a table, as base64. */
const contents = (db: Database, table: string) =>
  rows(db, `SELECT content FROM ${table} d JOIN files f ON f.id = d.file_id ORDER BY d.rowid`).map(
    ({ content }) => Buffer.from(content as Uint8Array).toString('base64'),
  )

const OLD_COLUMNS: Record<string, string> = {
  topic_id: 'tema_id',
  topic_type: 'tema_type',
  progress_report_id: 'sal_id',
  knowledge_skipped: 'manual_skipped',
}

/** What changed name inside the values. */
const NEW_VALUES: Record<string, string> = {
  tema: 'topic',
  sviluppo: 'development',
  collaudo: 'testing',
  produzione: 'production',
}
const newValue = (value: unknown) =>
  typeof value !== 'string'
    ? value
    : (NEW_VALUES[value] ?? value.replace('"sal_phases"', '"progress_phases"'))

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

// When the last one fails here, `schema.ts` changed and VAULT_VERSION did not. Raise it,
// and save here a vault of the new version too.
for (const version of ['0.1.0', '1.0.0', '2.0.0', '2.5.0', '3.1.1', 'v2', 'v3', 'v4']) {
  test(`a ${version} vault keeps every row and value`, async () => {
    const old = openOld(version)
    disk.set('default', toBase64(old))
    const now = await openCurrent()
    // The old tables may not allow the new value.
    old.run(`PRAGMA ignore_check_constraints = 1; ${CONVERTED[version] ?? ''}`)
    for (const [table, oldTable] of Object.entries(USER_TABLES)) {
      const from = [table, oldTable].find((t) => tables(old).includes(t))
      if (!from) continue
      const before = columns(old, from)
      const kept = columns(now, table).flatMap((column) => {
        const saved = [column, OLD_COLUMNS[column]].find((c) => before.includes(c))
        return saved ? [{ column, saved }] : []
      })
      assert.equal(kept.length, before.filter((c) => !MOVED_COLUMNS.includes(c)).length, table)
      const found = rows(now, `SELECT ${kept.map((k) => k.column)} FROM ${table} ORDER BY rowid`)
      const expected = rows(
        old,
        `SELECT ${kept.map((k) => `${k.saved} AS ${k.column}`)} FROM ${from} ORDER BY rowid`,
      ).map((row) =>
        Object.fromEntries(Object.entries(row).map(([c, value]) => [c, newValue(value)])),
      )
      assert.deepEqual(found.map(sameDay), expected, table)
      if (!before.includes('content_b64')) continue
      const inside = rows(old, `SELECT content_b64 FROM ${from} ORDER BY rowid`)
      assert.deepEqual(contents(now, table), inside.map((row) => row.content_b64), table)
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
  assert.match([...backups.keys()][0], /^before-update-\d{4}-\d\d-\d\d-\d{6}\.b64$/)
  await openCurrent()
  assert.equal(backups.size, 1)
})

test('an upgrade that fails leaves the saved vault as it was', async () => {
  const old = openOld('1.0.0')
  // In the way of the table that the upgrade builds.
  old.run('CREATE VIEW topics__new AS SELECT 1')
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

test('the names of 3.2.0 become those of today, also inside texts and choices', async () => {
  const old = openOld('v2')
  old.run(`
    UPDATE items SET stage = 'collaudo', body = 'See [Login](twice://tema/t1) and [x](https://a.b/tema/)' WHERE id = 'i1';
    UPDATE items SET stage = 'Beta' WHERE id = 'i2';
    UPDATE notes SET body = '[p](twice://lesson/l1) [s](twice://sal/s1) [i](twice://item/i1)' WHERE id = 'n1';
    INSERT INTO entity_links (id, owner_kind, owner_id, link_kind, value, created_at)
      VALUES ('k9', 'tema', 't1', 'url', 'https://a.b', '2026-03-02T09:00:00');
    INSERT INTO assignments (owner_kind, owner_id, person_id) VALUES ('tema', 't1', 'u1');
    INSERT INTO entity_documents (id, owner_kind, owner_id, name, content_b64, created_at)
      VALUES ('d9', 'tema', 't1', 'a.txt', 'aGVsbG8=', '2026-03-02T09:00:00');
    INSERT INTO manual_pages (id, project_id, title, body, created_at, updated_at)
      VALUES ('m1', 'p1', 'Area', '[t](twice://tema/t1)', '2026-03-02T09:00:00', '2026-03-02T09:00:00');
    INSERT INTO manual_page_topics (page_id, tema_id) VALUES ('m1', 't1');
    UPDATE workspace_settings SET entity_config_json =
      '{"stages":[{"id":"collaudo","label_en":"Check","label_it":"Verifica"}],"tema_priority":false,"sal_phases":false}';
    UPDATE projects SET config_json = '{"sal_phases":true,"other":1}' WHERE id = 'p1';
  `)
  disk.set('default', toBase64(old))
  const now = await openCurrent()
  const value = (sql: string) => now.exec(sql)[0]?.values[0][0]
  assert.equal(value(`SELECT stage FROM items WHERE id = 'i1'`), 'testing')
  assert.equal(value(`SELECT stage FROM items WHERE id = 'i2'`), 'Beta')
  assert.equal(
    value(`SELECT body FROM items WHERE id = 'i1'`),
    'See [Login](twice://topic/t1) and [x](https://a.b/tema/)',
  )
  assert.equal(
    value(`SELECT body FROM notes WHERE id = 'n1'`),
    '[p](twice://book-page/l1) [s](twice://progress-report/s1) [i](twice://item/i1)',
  )
  for (const table of ['entity_links', 'assignments', 'entity_documents']) {
    assert.equal(value(`SELECT owner_kind FROM ${table} WHERE owner_id = 't1'`), 'topic', table)
  }
  assert.equal(value(`SELECT topic_id FROM knowledge_page_topics WHERE page_id = 'm1'`), 't1')
  assert.equal(value(`SELECT body FROM knowledge_pages`), '[t](twice://topic/t1)')
  assert.equal(value(`SELECT config_json FROM projects WHERE id = 'p1'`), '{"progress_phases":true,"other":1}')
  const config = parseVaultEntityConfig(
    String(value('SELECT entity_config_json FROM vault_settings')),
  )
  assert.equal(config.stages.find((s) => s.id === 'testing')?.label_en, 'Check')
  assert.equal(config.topic_priority, false)
  assert.equal(config.progress_phases, false)
  // Nothing is left pointing at a table or a row that is not there.
  assert.deepEqual(now.exec('PRAGMA foreign_key_check'), [])
  assert.equal(value(`SELECT count(*) FROM sqlite_master WHERE instr(sql, 'temi') OR instr(sql, 'sal_')`), 0)
})

test('the pages of a book start from the oldest', async () => {
  const old = openOld('v2')
  old.run(`INSERT INTO lessons (id, title, book_id, created_at, updated_at) VALUES
    ('l2', 'Second', 'b1', '2026-03-04T09:00:00', '2026-03-09T09:00:00'),
    ('l0', 'First', 'b1', '2026-03-01T09:00:00', '2026-03-05T09:00:00')`)
  disk.set('default', toBase64(old))
  const pages = rows(await openCurrent(), 'SELECT id, sort_order FROM book_pages ORDER BY sort_order')
  assert.deepEqual(pages, [
    { id: 'l0', sort_order: 0 },
    { id: 'l1', sort_order: 1 },
    { id: 'l2', sort_order: 2 },
  ])
})

test('the pages without a book go in one of their own, once', async () => {
  const old = openOld('v4')
  old.run(`INSERT INTO book_pages (id, title, body, book_id, created_at, updated_at) VALUES
    ('a', 'Older', 'text', NULL, '2026-03-01T09:00:00', '2026-03-01T09:00:00'),
    ('b', 'Of a book that is gone', '', 'gone', '2026-03-02T09:00:00', '2026-03-02T09:00:00')`)
  disk.set('default', toBase64(old))
  const now = await openCurrent()
  const inOther = `SELECT p.id, p.body, p.sort_order FROM book_pages p
    JOIN books b ON b.id = p.book_id WHERE b.title = 'Other pages' ORDER BY p.sort_order`
  const expected = [
    { id: 'a', body: 'text', sort_order: 0 },
    { id: 'b', body: '', sort_order: 1 },
  ]
  assert.deepEqual(rows(now, inOther), expected)
  // The others stay where they were, and a second time changes nothing.
  giveEveryPageABook(now)
  assert.deepEqual(rows(now, inOther), expected)
  assert.deepEqual(rows(now, `SELECT id FROM book_pages WHERE book_id = 'b1' ORDER BY id`), [{ id: 'l1' }, { id: 'l2' }])
  assert.equal(rows(now, 'SELECT id FROM books').length, 2)
})

test('a vault of a newer version is refused, and stays as it was', async () => {
  const newer = openOld('v2')
  newer.run('PRAGMA user_version = 999')
  const saved = toBase64(newer)
  disk.set('default', saved)
  await assert.rejects(openCurrent(), /newer version/)
  assert.equal(disk.get('default'), saved)
})
