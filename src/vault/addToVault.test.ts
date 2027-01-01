/** Importing into a vault that has data: nothing of what was there may be lost. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { beforeEach, test } from 'node:test'
import { attachments, backups, disk, exported, failing, launch, resetDesktop } from '../test/fakeDesktop.ts'
import { listVaults } from './registry.ts'

type Client = Awaited<ReturnType<typeof launch>>

beforeEach(resetDesktop)

const AT = '2026-01-01T10:00:00'
const bytes = (text: string) => new Uint8Array(new TextEncoder().encode(text))

async function open(): Promise<Client> {
  const client = await launch()
  if ((await client.openDatabase()).firstLaunch) client.startFirstVault(false)
  return client
}

/** A file with the vault that `fill` makes, then an empty computer. */
async function fileWith(fill: (client: Client) => void | Promise<void>, password?: string) {
  const client = await open()
  await fill(client)
  await client.flushPersist()
  if (password) await client.enableVaultEncryption(password)
  await client.exportVault()
  const file = await client.readVaultFile(exported.file!)
  await resetDesktop()
  return file
}

const sql = (client: Client, text: string) => void client.getDatabase().exec(text)
const column = (client: Client, query: string) =>
  (client.getDatabase().exec(query)[0]?.values ?? []).map(([value]) => value)

/** An account, a project, a Topic and an Item, whose ids end with `n`. */
const work = (n: string, account = 'Acme') => `
  INSERT INTO accounts (id, name, created_at) VALUES ('acc${n}', '${account}', '${AT}');
  INSERT INTO projects (id, account_id, name, hot, created_at) VALUES ('prj${n}', 'acc${n}', 'Site', 1, '${AT}');
  INSERT INTO topics (id, project_id, title, notes, created_at) VALUES ('top${n}', 'prj${n}', 'T', 'see [A](twice://account/acc${n})', '${AT}');
  INSERT INTO items (id, project_id, topic_id, title, status, created_at, updated_at) VALUES ('itm${n}', 'prj${n}', 'top${n}', 'I', 'todo', '${AT}', '${AT}');`

test('the records are added to those of the open vault', async () => {
  const file = await fileWith((client) => sql(client, work('2')))
  const client = await open()
  sql(client, work('1'))
  const { added } = await client.addVaultFile(file)
  assert.deepEqual([added.projects, added.topics, added.items, added.accounts], [1, 1, 1, undefined])
  // Two projects with the same name stay two; the account is one, also in the links.
  assert.deepEqual(column(client, 'SELECT id FROM projects ORDER BY hot_sort_order'), ['prj1', 'prj2'])
  assert.deepEqual(column(client, 'SELECT account_id FROM projects'), ['acc1', 'acc1'])
  assert.deepEqual(column(client, `SELECT notes FROM topics WHERE id = 'top2'`), ['see [A](twice://account/acc1)'])
  const again = await open()
  assert.equal(again.countRows('items'), 2)
})

test('what is already here stays as it is, also when a file is added twice', async () => {
  const day = (id: string, text: string) => `
    INSERT INTO notes (id, title, body, kind, created_at, updated_at) VALUES ('${id}', '2026-01-01 Daily Note', '${text}', 'daily', '${AT}', '${AT}');
    INSERT INTO progress_reports (id, day, title, created_at, updated_at) VALUES ('rep${id}', '2026-01-01', 'P', '${AT}', '${AT}');
    INSERT INTO office_days (day, arrived_at, created_at, updated_at) VALUES ('2026-01-01', '${text}', '${AT}', '${AT}');`
  const file = await fileWith((client) =>
    sql(client, `${work('1')} ${work('2', 'Other')} ${day('n2', 'theirs')}
      INSERT INTO progress_entries (id, progress_report_id, project_id) VALUES ('e2', 'repn2', 'prj2');
      INSERT INTO note_documents (id, note_id, name, created_at) VALUES ('d2', 'n2', 'a.txt', '${AT}')`),
  )
  const client = await open()
  sql(client, `${work('1')} ${day('n1', 'mine')} UPDATE items SET title = 'changed here'`)
  await client.addVaultFile(file)
  const state = () => client.getDatabase().exec('SELECT * FROM notes; SELECT * FROM items; SELECT * FROM progress_entries; SELECT * FROM office_days')
  const before = state()
  assert.deepEqual(column(client, 'SELECT title FROM items ORDER BY id'), ['changed here', 'I'])
  assert.deepEqual(column(client, 'SELECT body FROM notes'), ['mine\n\ntheirs'])
  assert.deepEqual(column(client, 'SELECT note_id FROM note_documents'), ['n1'])
  assert.deepEqual(column(client, 'SELECT progress_report_id FROM progress_entries'), ['repn1'])
  assert.deepEqual(column(client, 'SELECT arrived_at FROM office_days'), ['mine'])
  assert.deepEqual((await client.addVaultFile(file)).added, {})
  assert.deepEqual(state(), before)
})

test('a running timer, the owner and the settings are those of the open vault', async () => {
  const config = (values: object) => `UPDATE vault_settings SET entity_config_json = '${JSON.stringify(values)}'`
  const file = await fileWith((client) =>
    sql(client, `${work('2')}
      INSERT INTO time_entries (id, item_id, started_at) VALUES ('t2', 'itm2', '2026-01-01T09:00:00');
      INSERT INTO people (id, name, is_me) VALUES ('p2', 'Bea', 1);
      INSERT INTO assignments VALUES ('item', 'itm2', 'p2');
      ${config({ custom_stage: 'Review', custom_type: 'Theirs', project_urls: false })}`),
  )
  const client = await open()
  sql(client, `INSERT INTO people (id, name, is_me) VALUES ('p1', 'Ada', 1); ${config({ custom_type: 'Mine' })}`)
  await client.addVaultFile(file)
  assert.deepEqual(column(client, 'SELECT ended_at FROM time_entries'), [AT])
  assert.deepEqual(column(client, 'SELECT is_me FROM people ORDER BY id'), [1, 0])
  assert.equal(client.countRows('assignments'), 1)
  const saved = JSON.parse(String(column(client, 'SELECT entity_config_json FROM vault_settings')[0]))
  assert.deepEqual([saved.custom_stage, saved.custom_type, saved.project_urls], ['Review', 'Mine', true])
  assert.equal(JSON.parse(String(column(client, 'SELECT config_json FROM projects')[0])).project_urls, false)
})

test('what was hidden from the team dashboard stays hidden, and so do the notes', async () => {
  const file = await fileWith((client) =>
    sql(client, `${work('2')} ${work('3', 'Other')}
      UPDATE topics SET dashboard_hidden = 1 WHERE id = 'top2';
      UPDATE topics SET dashboard_notes = 1 WHERE id = 'top3';
      UPDATE items SET dashboard_hidden = 1 WHERE id = 'itm2';
      UPDATE items SET dashboard_notes = 1 WHERE id = 'itm3'`),
  )
  const client = await open()
  // The choices of the open vault are for what is created in it.
  sql(client, `UPDATE vault_settings SET entity_config_json = '{"dashboard_hide_new":true,"dashboard_show_notes":true}'`)
  await client.addVaultFile(file)
  const choices = (table: string, choice: string) => column(client, `SELECT ${choice} FROM ${table} ORDER BY id`)
  assert.deepEqual(choices('topics', 'dashboard_hidden'), [1, 0])
  assert.deepEqual(choices('topics', 'dashboard_notes'), [0, 1])
  assert.deepEqual(choices('items', 'dashboard_hidden'), [1, 0])
  assert.deepEqual(choices('items', 'dashboard_notes'), [0, 1])
})

test('a file of version 5 is added to a vault of today, with its notes hidden', async () => {
  const client = await open()
  sql(client, work('1'))
  const old = new (client.getDatabase().constructor as new () => ReturnType<typeof client.getDatabase>)()
  old.exec(readFileSync(new URL('../test/samples/v5.sql', import.meta.url), 'utf8'))
  const items = Number(old.exec('SELECT COUNT(*) FROM items')[0].values[0][0])
  assert.ok(items > 0)
  const { added } = await client.addVaultFile({ text: Buffer.from(old.export()).toString('base64') })
  assert.equal(added.items, items)
  assert.equal(client.countRows('items'), items + 1)
  assert.equal(client.countRows('items WHERE dashboard_notes <> 0'), 0)
})

test('an error while adding leaves the open vault as it was', async () => {
  const file = await fileWith(async (client) => {
    sql(client, work('2'))
    await addDocument(client)
    client.getDatabase().run(`PRAGMA foreign_keys = OFF; UPDATE items SET project_id = 'nowhere', topic_id = NULL`)
  })
  const client = await open()
  sql(client, work('1'))
  await assert.rejects(client.addVaultFile(file), /FOREIGN KEY/)
  assert.deepEqual(column(client, 'SELECT id FROM projects'), ['prj1'])
  assert.equal(attachments.size, 0)
  // The vault still saves.
  assert.equal(await client.saveVault(), null)
})

async function addDocument(client: Client) {
  const file_id = await client.keepFile(bytes('inside'), 'x')
  client.addDocument({ kind: 'loose' }, { name: 'a.txt', file_id, size_bytes: 6 })
}
const readDocument = async (client: Client) =>
  new TextDecoder().decode(await client.readFile(client.listDocuments({ kind: 'loose' })[0].file_id))

test('an encrypted file is added with its documents, and the open vault keeps its own password', async () => {
  const file = await fileWith(addDocument, 'theirs')
  const client = await open()
  sql(client, work('1'))
  await client.enableVaultEncryption('mine')
  await assert.rejects(client.addVaultFile(file, 'wrong'), /Wrong password/)
  assert.equal(backups.size, 0)
  await client.addVaultFile(file, 'theirs')
  assert.equal(await readDocument(client), 'inside')
  const again = await launch()
  await again.openDatabase()
  await again.unlockVaultWithPassword('mine')
  assert.equal(await readDocument(again), 'inside')
})

test('a vault with data is backed up before it is replaced, an empty one is not', async () => {
  const file = await fileWith((client) => sql(client, work('2')))
  const client = await open()
  assert.equal((await client.importVault(file)).backup, null)
  assert.equal(backups.size, 0)
  const { backup } = await client.importVault(file)
  assert.match(backup!, /before-import-\d{4}-\d\d-\d\d-\d{6}\.b64$/)
  assert.equal(backups.size, 1)
})

for (const how of ['importVault', 'addVaultFile'] as const) {
  test(`without the backup the vault does not change (${how})`, async () => {
    const file = await fileWith((client) => sql(client, work('2')))
    const client = await open()
    sql(client, work('1'))
    failing.backup = 'disk full'
    await assert.rejects(client[how](file), /disk full/)
    assert.deepEqual(column(client, 'SELECT id FROM projects'), ['prj1'])
  })
}

test('the documents of a replaced vault stay as long as its backup needs them', async () => {
  const file = await fileWith((client) => sql(client, work('2')))
  const client = await open()
  await addDocument(client)
  await client.importVault(file)
  await client.tidyFiles()
  const [name, content] = [...backups][0]
  const on = (day: string) => {
    backups.clear()
    backups.set(name.replace(/\d{4}-\d\d-\d\d/, day), content)
  }
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)
  on(daysAgo(20))
  sql(client, `UPDATE files SET deleted_on = '${daysAgo(20)}'`)
  await client.tidyFiles()
  assert.equal(attachments.size, 1)
  on(daysAgo(40))
  await client.tidyFiles()
  assert.equal(attachments.size, 0)
})

test('a new vault takes the file and leaves the open one alone', async () => {
  const file = await fileWith(async (client) => {
    sql(client, work('2'))
    await addDocument(client)
  }, 'theirs')
  const client = await open()
  sql(client, work('1'))
  await assert.rejects(client.importAsNewVault(file, 'New', 'wrong'), /Wrong password/)
  failing.attachment = () => 'disk full'
  await assert.rejects(client.importAsNewVault(file, 'New', 'theirs'), /disk full/)
  failing.attachment = () => null
  assert.equal(listVaults().length, 1)
  await client.importAsNewVault(file, 'New', 'theirs')
  assert.deepEqual(listVaults().map(({ name }) => name), ['New', 'Vault'])
  assert.deepEqual(column(client, 'SELECT id FROM projects'), ['prj2'])
  assert.equal(await readDocument(client), 'inside')
  assert.match(disk.get(client.currentVaultId())!, /^\{/)
  await client.openDatabase('default')
  assert.deepEqual(column(client, 'SELECT id FROM projects'), ['prj1'])
  assert.ok(!client.isVaultEncrypted())
})

test('a backup of the open vault, imported as a new one, brings its documents', async () => {
  const client = await open()
  await addDocument(client)
  await client.importAsNewVault({ text: client.exportDatabaseBase64() }, 'Before')
  assert.equal(await readDocument(client), 'inside')
  assert.equal(attachments.size, 2)
})
