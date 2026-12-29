/**
 * The team dashboard may only hold what was chosen for sharing, must follow
 * the vault, and must not outlive its settings. The Tauri side is in memory.
 */
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { beforeEach, mock, test } from 'node:test'
import type { Person } from './types.ts'

type Args = Record<string, string>

const disk = new Map<string, string>()
const shared = new Map<string, string>()
const queued = new Map<string, Args>()
let driveError: string | null = null

async function invoke(cmd: string, args: Args = {}) {
  const id = args.vaultId!
  if (cmd === 'load_db_dump') return disk.get(id) ?? null
  if (cmd === 'save_db_dump') disk.set(id, args.data!)
  if (cmd === 'queue_dashboard') queued.set(id, args)
  if (cmd === 'write_dashboard') {
    const page = queued.get(id)
    if (!page) return null
    if (driveError) throw driveError
    queued.delete(id)
    const path = `${page.folder}/${page.filename}`
    shared.set(path, page.content!)
    return path
  }
  if (cmd === 'remove_dashboard') {
    if (driveError) throw driveError
    shared.delete(args.path!)
  }
  return null
}

const storage = new Map<string, string>()
const g = globalThis as Record<string, unknown>
g.localStorage = {
  getItem: (k: string) => storage.get(k) ?? null,
  setItem: (k: string, v: string) => void storage.set(k, String(v)),
  removeItem: (k: string) => void storage.delete(k),
}
g.window = { __TAURI_INTERNALS__: { invoke } }
console.error = () => {}

const client = await import('./client.ts')
const q = await import('../test/queries.ts')
const people = await import('./people.ts')
const dashboard = await import('./dashboard.ts')
const { dashboardPref, saveDashboardPref, isInsideFolder } = await import(
  '../lib/dashboardPref.ts'
)
const { autoBackupPref } = await import('../lib/autoBackupPref.ts')

const person = (id: string, is_me = false): Person => ({
  id,
  name: id,
  email: `${id}@private.example`,
  role: '',
  is_me,
})

async function settle(): Promise<void> {
  await client.flushPersist()
  for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r))
}

async function turnOn(folder = '/team'): Promise<void> {
  dashboardPref.save({ enabled: true, folder })
  await dashboard.refreshDashboard()
}

const page = () => [...shared.values()].join('')

function project() {
  const account = q.createAccount('Secret client')
  return q.createProject({ account_id: account.id, name: 'Portal' })
}

let vault = 0
beforeEach(async () => {
  await client.flushPersist() // Its timer belongs to the clock reset here.
  mock.timers.reset()
  mock.timers.enable({ apis: ['setTimeout'] })
  driveError = null
  storage.clear()
  shared.clear()
  queued.clear()
  await client.switchDatabaseVault(`v${++vault}`, { welcomeIfEmpty: false })
  const { createVault } = await import('../lib/vaults.ts')
  const meta = createVault(`Vault ${vault}`)
  await client.switchDatabaseVault(meta.id, { welcomeIfEmpty: false })
  people.savePeople([person('Ada', true), person('Bob'), person('Eve')])
  await settle()
})

test('the page holds every item but hidden ones, without private fields', async () => {
  const p = project()
  const t = q.createTopic(p.id, 'Orders', 'PRIVATE topic notes')
  const yes = q.createItem({ project_id: p.id, topic_id: t.id, title: '<b>Fix</b> & ship', body: 'PRIVATE body', status: 'in_progress' })
  const no = q.createItem({ project_id: p.id, title: 'HIDDEN title' })
  q.addEntityLink('item', yes.id, 'url', 'https://PRIVATE.example')
  q.updateItem(no.id, { dashboard_hidden: true })
  await turnOn()
  assert.match(page(), /&lt;b&gt;Fix&lt;\/b&gt; &amp; ship/)
  assert.match(page(), /Portal › Orders/)
  for (const secret of ['PRIVATE', 'HIDDEN', 'Secret client', 'private.example', 'http://', 'https://']) {
    assert.ok(!page().includes(secret), secret)
  }
  // The only script is the print button's, and the policy allows just that one.
  const scripts = [...page().matchAll(/<script>(.*?)<\/script>/g)]
  assert.equal(page().split('<script').length - 1, 1)
  const hash = createHash('sha256').update(scripts[0]![1]!).digest('base64')
  assert.ok(page().includes(`script-src 'sha256-${hash}'`))
})

test('credentials in a title are hidden', async () => {
  q.createItem({ project_id: project().id, title: 'Login password: hunter2' })
  await turnOn()
  assert.ok(!page().includes('hunter2'))
})

test('people: item, then topic, then the owner', () => {
  const p = project()
  const t = q.createTopic(p.id, 'T')
  const i = q.createItem({ project_id: p.id, topic_id: t.id, title: 'I' })
  const names = () => people.peopleOnItem(i).map((x) => x.name)
  assert.deepEqual(names(), ['Ada'])
  people.setAssignee('topic', t.id, 'Bob', true)
  assert.deepEqual(names(), ['Bob'])
  people.setAssignee('item', i.id, 'Eve', true)
  people.setAssignee('item', i.id, 'Ada', true)
  assert.deepEqual(names(), ['Ada', 'Eve'])
  people.savePeople([person('Ada', true), person('Bob')])
  assert.deepEqual(names(), ['Ada'])
})

test('an Item can drop its Topic’s person and take another', () => {
  const p = project()
  const t = q.createTopic(p.id, 'T')
  const i = q.createItem({ project_id: p.id, topic_id: t.id, title: 'I' })
  const names = () => people.peopleOnItem(i).map((x) => x.name)
  people.setAssignee('topic', t.id, 'Bob', true)

  // What the picker does: the inherited person is copied, then removed.
  people.setAssignee('item', i.id, 'Bob', true)
  people.setAssignee('item', i.id, 'Bob', false)
  assert.equal(people.inheritsPeople(i.id), false)
  assert.deepEqual(people.listAssigneeIds('item', i.id), [])
  assert.deepEqual(names(), ['Ada'])

  people.setAssignee('item', i.id, 'Eve', true)
  assert.deepEqual(names(), ['Eve'])
})

test('deleting work leaves no assignments behind', () => {
  const p = project()
  const t = q.createTopic(p.id, 'T')
  const i = q.createItem({ project_id: p.id, topic_id: t.id, title: 'I' })
  people.setAssignee('topic', t.id, 'Bob', true)
  people.setAssignee('item', i.id, 'Eve', true)
  q.deleteProject(p.id)
  assert.equal(client.getDatabase().exec('SELECT * FROM assignments').length, 0)
})

test('the Topic hide switch covers its items and the new ones', () => {
  const p = project()
  const t = q.createTopic(p.id, 'T')
  const old = q.createItem({ project_id: p.id, topic_id: t.id, title: 'old' })
  q.updateTopic(t.id, { dashboard_hidden: true })
  assert.equal(q.getItem(old.id)!.dashboard_hidden, true)
  const fresh = q.createItem({ project_id: p.id, topic_id: t.id, title: 'new' })
  assert.equal(fresh.dashboard_hidden, true)
  q.updateItem(fresh.id, { dashboard_hidden: false })
  q.updateTopic(t.id, { title: 'renamed' })
  assert.equal(q.getItem(fresh.id)!.dashboard_hidden, false)
})

test('old finished work and archived projects are left out', () => {
  const p = project()
  for (const title of ['recent', 'old']) {
    const i = q.createItem({ project_id: p.id, title })
    q.updateItem(i.id, { status: 'done' })
  }
  client.getDatabase().run(`UPDATE items SET end_date = '2020-01-01T10:00:00' WHERE title = 'old'`)
  const titles = () => dashboard.collectDashboard('it').items.map((i) => i.title)
  assert.deepEqual(titles(), ['recent'])
  q.updateProject(p.id, { archived: true })
  assert.deepEqual(titles(), [])
})

test('a change reaches the page after the wait', async () => {
  const i = q.createItem({ project_id: project().id, title: 'First' })
  await settle()
  await turnOn()
  q.updateItem(i.id, { title: 'Second' })
  await settle()
  assert.match(page(), /First/)
  mock.timers.tick(30_000)
  await settle()
  assert.match(page(), /Second/)
})

test('a failure is reported and retried', async () => {
  driveError = 'folder not found'
  await turnOn()
  assert.equal(dashboardPref.load().lastError, 'folder not found')
  driveError = null
  mock.timers.tick(60_000)
  await settle()
  assert.equal(dashboardPref.load().lastError, null)
  assert.equal(shared.size, 1)
})

test('moving or turning off removes the old page, also after a failure', async () => {
  await turnOn('/one')
  await turnOn('/two')
  assert.deepEqual([...shared.keys()].map((k) => k.split('/')[1]), ['two'])
  driveError = 'offline'
  assert.equal(await dashboard.stopDashboard(), false)
  assert.equal(shared.size, 1)
  driveError = null
  await dashboard.refreshDashboard()
  assert.equal(shared.size, 0)
  assert.equal(dashboardPref.load().lastError, null)
})

test('no page without the owner name, or next to a backup', async () => {
  autoBackupPref.save({ enabled: true, folder: '/TEAM/backups/' })
  await turnOn()
  assert.match(dashboardPref.load().lastError!, /whole vault/)
  assert.equal(shared.size, 0)
  autoBackupPref.save({ folder: '/teammates' })
  people.savePeople([])
  await dashboard.refreshDashboard()
  assert.match(dashboardPref.load().lastError!, /your own name/)
  assert.ok(isInsideFolder('C:\\Team\\', 'c:/team'))
  assert.ok(!isInsideFolder('/teammates', '/team'))
})

test('a vault from before this feature opens with everything shown and nothing lost', async () => {
  const p = project()
  const t = q.createTopic(p.id, 'T', 'notes')
  const i = q.createItem({ project_id: p.id, topic_id: t.id, title: 'kept', body: 'text' })
  const db = client.getDatabase()
  db.run('ALTER TABLE items DROP COLUMN dashboard_hidden')
  db.run('ALTER TABLE topics DROP COLUMN dashboard_hidden')
  db.run('DROP TABLE people')
  db.run('DROP TABLE assignments')
  db.run('PRAGMA user_version = 1')
  client.persistDatabase()
  await client.flushPersist()
  const { content } = await client.exportVaultFileContent()
  await client.loadDatabaseFromImportText(content)
  assert.equal(q.getItem(i.id)!.body, 'text')
  assert.equal(q.getItem(i.id)!.dashboard_hidden, false)
  assert.equal(q.getTopic(t.id)!.notes, 'notes')
  assert.deepEqual(people.listPeople(), [])
  // And the new data survives a save and reopen.
  q.updateItem(i.id, { dashboard_hidden: true })
  people.savePeople([person('Ada', true)])
  await client.loadDatabaseFromImportText((await client.exportVaultFileContent()).content)
  assert.equal(q.getItem(i.id)!.dashboard_hidden, true)
  assert.equal(people.listPeople()[0]!.name, 'Ada')
})

test('a new item takes the Topic due date unless it is given one', () => {
  const p = project()
  const t = q.createTopic(p.id, 'T')
  q.updateTopic(t.id, { due_at: '2030-05-20' })
  const inherited = q.createItem({ project_id: p.id, topic_id: t.id, title: 'a' })
  assert.equal(inherited.due_at, q.getTopic(t.id)!.due_at)
  assert.ok(inherited.due_at)
  const own = q.createItem({ project_id: p.id, topic_id: t.id, title: 'b', due_at: '2030-05-10' })
  assert.match(own.due_at!, /^2030-05-10/)
  const loose = q.createItem({ project_id: p.id, title: 'c' })
  assert.equal(loose.due_at, null)
})
