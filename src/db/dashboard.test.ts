/**
 * The team dashboard may only hold what was chosen for sharing, must follow
 * the vault, and must not outlive its settings. The Tauri side is in memory.
 */
import assert from 'node:assert/strict'
import { beforeEach, mock, test } from 'node:test'
import type { DashboardData } from '../lib/dashboard/data.ts'

type Args = Record<string, string>

const disk = new Map<string, string>()
const shared = new Map<string, string>()
const queued = new Map<string, Args>()
let driveError: string | null = null
let pagesWritten = 0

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
  if (cmd === 'read_dashboard_folder') {
    if (driveError) throw driveError
    // As the desktop side does: exact names only.
    const names = [...shared.keys()].filter((p) => p.startsWith(`${args.folder}/`)).map((p) => p.slice(args.folder!.length + 1))
    return {
      files: names.filter((n) => /^twice-dashboard-[0-9a-f]{8}\.js$/.test(n)).sort(),
      page: shared.get(`${args.folder}/${PAGE_NAME}`) ?? '',
    }
  }
  if (cmd === 'write_dashboard_page') {
    if (driveError) throw driveError
    shared.set(`${args.folder}/${PAGE_NAME}`, args.content!)
    pagesWritten++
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

const client = await import('../test/client.ts')
const q = await import('../test/queries.ts')
const people = await import('./people.ts')
const dashboard = await import('./dashboard.ts')
const { dashboardPref, isInsideFolder } = await import('../lib/dashboardPref.ts')
const { autoBackupPref } = await import('../lib/autoBackupPref.ts')
const { PAGE_NAME } = await import('../lib/dashboard/page.ts')

async function settle(): Promise<void> {
  await client.flushPersist()
  for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r))
}

/** For what ends on another thread, such as the hash of the page. */
async function until(done: () => boolean): Promise<void> {
  const end = performance.now() + 5_000
  while (!done() && performance.now() < end) await new Promise((r) => setImmediate(r))
}

async function turnOn(folder = '/team'): Promise<void> {
  dashboardPref.save({ enabled: true, folder })
  await dashboard.refreshDashboard()
}

/** The data files in a folder, as they are. */
const files = (folder = '/team') => [...shared.keys()].filter((p) => p.startsWith(`${folder}/`) && p.endsWith('.js'))
const raw = () => files().map((path) => shared.get(path)).join('')
const page = (folder = '/team') => shared.get(`${folder}/${PAGE_NAME}`) ?? ''

/** What a browser gets from a data file. */
function load(script: string): DashboardData {
  let data: unknown
  new Function('twiceDashboard', script)((value: unknown) => (data = value))
  return data as DashboardData
}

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
  pagesWritten = 0
  storage.clear()
  shared.clear()
  queued.clear()
  await client.openDatabase(`v${++vault}`)
  const { createVault } = await import('../vault/registry.ts')
  const meta = createVault(`Vault ${vault}`)
  await client.openDatabase(meta.id)
  people.saveMyName('Ada')
  await settle()
})

test('the data holds every Item but hidden ones, without private fields', async () => {
  const p = project()
  const t = q.createTopic(p.id, 'Orders', 'PRIVATE topic notes')
  const yes = q.createItem({ project_id: p.id, topic_id: t.id, title: '</script><b>Fix</b>\u2028& ship', body: 'PRIVATE body', status: 'in_progress' })
  const no = q.createItem({ project_id: p.id, title: 'HIDDEN title', body: 'HIDDEN body' })
  q.addEntityLink({ kind: 'item', id: yes.id }, 'path', 'C:\\PRIVATE')
  q.addEntityLink({ kind: 'topic', id: t.id }, 'path', 'C:\\PRIVATE')
  q.addEntityLink({ kind: 'project', id: p.id }, 'url', 'https://PRIVATE.example')
  q.addEntityLink({ kind: 'item', id: no.id }, 'url', 'https://HIDDEN.example')
  q.addDocument({ kind: 'item', id: yes.id }, { name: 'PRIVATE.pdf', file_id: 'f', size_bytes: 1 })
  q.addItemRelation(yes.id, no.id)
  q.updateItem(no.id, { dashboard_hidden: true, dashboard_notes: true })
  await turnOn()
  const data = load(raw())
  assert.equal(data.name, 'Ada')
  assert.deepEqual(data.items.map((i) => i.title), ['</script><b>Fix</b>\u2028& ship'])
  assert.equal(data.items[0]!.topic, 'Orders')
  assert.deepEqual(data.items[0]!.related, [])
  assert.ok(!('notes' in data.items[0]!))
  assert.deepEqual(data.topics!.map((topic) => [topic.title, 'notes' in topic]), [['Orders', false]])
  assert.equal(data.items[0]!.inTopic, 0)
  // Nothing that could end a script, and nothing private in the page either.
  assert.ok(!/[<\u2028]/.test(raw()))
  for (const secret of ['PRIVATE', 'HIDDEN', 'Secret client', yes.id]) {
    assert.ok(!(raw() + page()).includes(secret), secret)
  }
  assert.ok(!page().includes('Ada'))
})

test('notes go out only for the Items that show them, without secrets, pictures or addresses in the app', async () => {
  const body = [
    '# Plan',
    'See [Other](twice://item/abc) and [site](https://example.com) ![chart](https://PRIVATE.example/x.png)',
    '**password**: hunter2',
    '- [x] token = hunter3',
  ].join('\n\n')
  const p = project()
  const i = q.createItem({ project_id: p.id, title: 'Login password: hunter1', body })
  await turnOn()
  assert.ok(!raw().includes('Plan'))
  q.updateItem(i.id, { dashboard_notes: true })
  await dashboard.refreshDashboard()
  const [item] = load(raw()).items
  assert.deepEqual(item!.notes!.map((n) => n.type), ['heading', 'paragraph', 'paragraph', 'taskList'])
  assert.deepEqual(item!.notes![1]!.content!.map(({ text, href }) => [text, href]), [
    ['See ', undefined], ['Other', undefined], [' and ', undefined], ['site', 'https://example.com'], [' ', undefined],
  ])
  assert.equal(item!.notes![3]!.content![0]!.checked, true)
  for (const secret of ['hunter', 'twice://', 'PRIVATE']) assert.ok(!raw().includes(secret), secret)
})

test('the web links of an Item go out cleaned, unless their section is off', () => {
  const i = q.createItem({ project_id: project().id, title: 'I' })
  const owner = { kind: 'item', id: i.id } as const
  const links = () => dashboard.collectDashboard('en').items[0]!.urls
  const first = q.addEntityLink(owner, 'url', 'https://ada:hunter2@example.com/a?id=7&access_token=hunter2#code=hunter2')
  q.updateEntityLink(first.id, { title: ' Ticket password: hunter2 ' })
  q.addEntityLink(owner, 'url', 'example.com/b')
  for (const other of ['', 'javascript:alert(1)', 'file:///C:/x']) q.addEntityLink(owner, 'url', other)
  assert.deepEqual(links(), [
    { title: 'Ticket [REDACTED]', href: 'https://example.com/a?id=7&access_token=REDACTED#code=REDACTED' },
    { title: '', href: 'https://example.com/b' },
  ])
  q.showSection(owner, 'url', false)
  assert.deepEqual(links(), [])
})

test('a Topic goes out with its links and, when shown, its notes; hidden or long finished it does not', () => {
  const p = project()
  const t = q.createTopic(p.id, 'Orders', 'Plan, password: hunter2')
  const owner = { kind: 'topic', id: t.id } as const
  q.addEntityLink(owner, 'url', 'https://ada:hunter2@example.com/a')
  const i = q.createItem({ project_id: p.id, topic_id: t.id, title: 'i' })
  const empty = q.createTopic(p.id, 'Empty')
  const read = () => {
    const { topics, items } = dashboard.collectDashboard('en')
    return { topics: topics!, items }
  }
  const [orders, none] = read().topics
  assert.deepEqual([orders!.title, orders!.status, orders!.urls], ['Orders', 'todo', [{ title: '', href: 'https://example.com/a' }]])
  assert.ok(!('notes' in orders!))
  assert.deepEqual([none!.title, none!.status], ['Empty', null])

  q.updateTopic(t.id, { dashboard_notes: true })
  const notes = JSON.stringify(read().topics[0]!.notes)
  assert.ok(notes.includes('Plan') && !notes.includes('hunter2'))
  q.showSection(owner, 'url', false)
  assert.deepEqual(read().topics[0]!.urls, [])

  // Hidden, while its Item is shown: only its title stays, on the Item.
  q.updateTopic(t.id, { dashboard_hidden: true })
  q.updateItem(i.id, { dashboard_hidden: false })
  assert.deepEqual(read().topics.map((topic) => topic.title), ['Empty'])
  assert.deepEqual([read().items[0]!.topic, read().items[0]!.inTopic], ['Orders', null])

  q.updateTopic(t.id, { dashboard_hidden: false })
  q.updateTopic(empty.id, { dashboard_hidden: true })
  q.updateItem(i.id, { status: 'done' })
  assert.deepEqual(read().topics.map((topic) => topic.status), ['done'])
  client.getDatabase().run(`UPDATE items SET end_date = '2020-01-01T10:00:00'`)
  assert.deepEqual(read().topics, [])
})

test('the priority and the dates of a Topic go out only where Twice shows them', () => {
  const t = q.createTopic(project().id, 'T')
  q.updateTopic(t.id, { priority: 1, due_at: '2030-05-20' })
  const seen = () => dashboard.collectDashboard('en').topics!.map((topic) => [topic.highPriority, topic.due])
  q.updateVaultEntityConfig({ topic_priority: true, topic_due_dates: true })
  assert.deepEqual(seen(), [[true, '2030-05-20']])
  q.updateVaultEntityConfig({ topic_priority: false, topic_due_dates: false })
  assert.deepEqual(seen(), [[false, null]])
})

test('the work of a HOT project says so', () => {
  const p = project()
  const other = q.createProject({ account_id: null, name: 'Attic' })
  const t = q.createTopic(p.id, 'Orders')
  q.createItem({ project_id: p.id, topic_id: t.id, title: 'Ship' })
  q.createItem({ project_id: other.id, title: 'Move' })
  q.setProjectHot(p.id, true)
  const data = dashboard.collectDashboard('en')
  assert.deepEqual(data.topics!.map(({ title, hot }) => [title, hot]), [['Orders', true]])
  assert.deepEqual(Object.fromEntries(data.items.map(({ title, hot }) => [title, hot])), { Ship: true, Move: false })
})

test('the names Twice gives are in the language of the page', () => {
  q.createItem({ project_id: project().id, title: 'I', priority: 1 })
  const inItalian = dashboard.collectDashboard('it')
  assert.deepEqual([inItalian.statuses.todo, inItalian.items[0]!.priority], ['Da fare', 'Alta'])
  assert.equal(dashboard.collectDashboard('en').statuses.todo, 'To do')
})

test('relations point to the other Item, seen from each side', () => {
  const p = project()
  const a = q.createItem({ project_id: p.id, title: 'a' })
  const b = q.createItem({ project_id: p.id, title: 'b' })
  q.addItemRelation(a.id, b.id, 'depends_on')
  const { items } = dashboard.collectDashboard('en')
  const seen = items.map((i) => [i.title, i.related.map((r) => [r.mode, items[r.item]!.title])])
  assert.deepEqual(Object.fromEntries(seen), { a: [['depends_on', 'b']], b: [['blocks', 'a']] })
})

test('what was assigned to a colleague is still the owner’s, and their rows stay', () => {
  const i = q.createItem({ project_id: project().id, title: 'I' })
  q.insertRow('people', { id: 'bob', name: 'Bob', email: 'bob@example.com', sort_order: 1 })
  q.write(`INSERT INTO assignments VALUES ('item', :id, 'bob')`, { id: i.id })
  people.saveMyName(' Ada B. ')
  people.saveMyName('')
  const { name, items } = dashboard.collectDashboard('en')
  assert.equal(name, 'Ada B.')
  assert.equal(items.length, 1)
  assert.deepEqual(q.allRows('SELECT name, is_me FROM people ORDER BY name'), [{ name: 'Ada B.', is_me: 1 }, { name: 'Bob', is_me: 0 }])
  assert.equal(q.countRows('assignments'), 1)
})

test('the choices of the vault apply only to what is created later', () => {
  const p = project()
  const t = q.createTopic(p.id, 'T')
  const old = q.createItem({ project_id: p.id, title: 'old' })
  assert.deepEqual([old.dashboard_hidden, old.dashboard_notes], [false, false])
  q.updateVaultEntityConfig({ dashboard_hide_new: true, dashboard_show_notes: true })
  assert.deepEqual(q.getItem(old.id), old)
  const loose = q.createItem({ project_id: p.id, title: 'new' })
  assert.deepEqual([loose.dashboard_hidden, loose.dashboard_notes], [true, true])
  const topic = q.createTopic(p.id, 'N')
  assert.deepEqual([t.dashboard_notes, topic.dashboard_hidden, topic.dashboard_notes], [false, true, true])
  // In a Topic it follows the Topic.
  assert.equal(q.createItem({ project_id: p.id, topic_id: t.id, title: 'in' }).dashboard_hidden, false)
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

test('a change reaches the data after the wait, and the page is not written again', async () => {
  const i = q.createItem({ project_id: project().id, title: 'First' })
  await settle()
  await turnOn()
  q.updateItem(i.id, { title: 'Second' })
  await settle()
  assert.match(raw(), /First/)
  mock.timers.tick(9_999)
  assert.equal(queued.size, 1)
  mock.timers.tick(1)
  await settle()
  assert.match(raw(), /Second/)
  assert.equal(pagesWritten, 1)
})

test('a failure is reported and retried', async () => {
  driveError = 'folder not found'
  await turnOn()
  assert.equal(dashboardPref.load().lastError, 'folder not found')
  driveError = null
  mock.timers.tick(60_000)
  await until(() => dashboardPref.load().lastError === null)
  assert.equal(dashboardPref.load().lastError, null)
  assert.equal(files().length, 1)
  assert.ok(page())
})

test('two vaults share one page, and each one touches only its own data', async () => {
  await turnOn()
  const [ada] = files()
  const before = shared.get(ada!)
  const { createVault } = await import('../vault/registry.ts')
  const other = createVault('Of Bob')
  await client.openDatabase(other.id)
  people.saveMyName('Bob')
  // What OneDrive leaves after a conflict is nobody's.
  shared.set('/team/twice-dashboard-1a2b3c4d-PC.js', 'copy')
  await turnOn()
  const bob = files().find((path) => path !== ada && !path.includes('PC'))!
  assert.equal(load(shared.get(bob)!).name, 'Bob')
  assert.equal(shared.get(ada!), before)
  const loaded = [...page().matchAll(/<script src="([^"]+)"/g)].map((m) => `/team/${m[1]}`)
  assert.deepEqual(loaded, [ada, bob].sort())
  assert.equal(pagesWritten, 2)

  await dashboard.stopDashboard()
  assert.deepEqual(files().sort(), [ada, '/team/twice-dashboard-1a2b3c4d-PC.js'].sort())
  assert.ok(page())
})

test('someone who left goes off the page at the next update', async () => {
  shared.set('/team/twice-dashboard-00000000.js', 'x')
  await turnOn()
  assert.match(page(), /00000000/)
  shared.delete('/team/twice-dashboard-00000000.js')
  await dashboard.refreshDashboard()
  assert.ok(!page().includes('00000000'))
})

test('an older or damaged page is replaced, a newer one never is', async () => {
  const at = `/team/${PAGE_NAME}`
  for (const old of ['<meta name="twice-dashboard" content="0">', '<html']) {
    shared.set(at, old)
    await turnOn()
    assert.match(page(), /content="7"/)
  }
  const newer = '<meta name="twice-dashboard" content="99">'
  shared.set(at, newer)
  await turnOn()
  assert.equal(page(), newer)
  assert.equal(files().length, 1)
})

test('the page a vault had of its own, up to version 4.5, is removed', async () => {
  const old = '/team/twice-dashboard-1a2b3c4d.html'
  shared.set(old, 'old page')
  dashboardPref.save({ filename: 'twice-dashboard-1a2b3c4d.html', lastPath: old })
  await turnOn()
  assert.deepEqual([...shared.keys()].sort(), ['/team/twice-dashboard-1a2b3c4d.js', `/team/${PAGE_NAME}`])
  assert.deepEqual(dashboardPref.load().stalePaths, [])
})

test('moving or turning off removes the old data, also after a failure', async () => {
  await turnOn('/one')
  await turnOn('/two')
  assert.equal(files('/one').length, 0)
  assert.equal(files('/two').length, 1)
  driveError = 'offline'
  assert.equal(await dashboard.stopDashboard(), false)
  assert.equal(files('/two').length, 1)
  driveError = null
  await dashboard.refreshDashboard()
  assert.equal(files('/two').length, 0)
  assert.equal(dashboardPref.load().lastError, null)
})

test('nothing is written without the owner name, or next to a backup', async () => {
  autoBackupPref.save({ enabled: true, folder: '/TEAM/backups/' })
  await turnOn()
  assert.match(dashboardPref.load().lastError!, /whole vault/)
  assert.equal(shared.size, 0)
  autoBackupPref.save({ folder: '/teammates' })
  client.getDatabase().run('DELETE FROM people')
  await dashboard.refreshDashboard()
  assert.match(dashboardPref.load().lastError!, /your name/)
  assert.equal(shared.size, 0)
  assert.ok(isInsideFolder('C:\\Team\\', 'c:/team'))
  assert.ok(!isInsideFolder('/teammates', '/team'))
})

test('the choices of an Item and the name survive a save and reopen', async () => {
  const i = q.createItem({ project_id: project().id, title: 'kept' })
  q.updateItem(i.id, { dashboard_hidden: true, dashboard_notes: true })
  await client.importVault({ text: await client.vaultFileContent() })
  const { dashboard_hidden, dashboard_notes } = q.getItem(i.id)!
  assert.deepEqual([dashboard_hidden, dashboard_notes], [true, true])
  assert.equal(people.getMyName(), 'Ada')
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
