/** The tree read at each change, and the pages that start from it. */
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { resetDesktop } from '../test/fakeDesktop.ts'

const client = await import('../test/client.ts')
const q = await import('../test/queries.ts')
const { listPickup } = await import('../lib/pickup.ts')
const { treeProjects } = await import('../lib/tree.ts')
const { createVault } = await import('../vault/registry.ts')

beforeEach(async () => {
  await client.flushPersist()
  resetDesktop()
  await client.openDatabase(createVault('Test').id)
})

const names = (list: { name?: string; title?: string }[]) => list.map((r) => r.name ?? r.title)

test('every record is in its place; archived projects are left out', () => {
  const account = q.createAccount('Client')
  const portal = q.createProject({ account_id: account.id, name: 'Portal' })
  const own = q.createProject({ name: 'Own' })
  const old = q.createProject({ account_id: account.id, name: 'Old' })
  q.updateProject(old.id, { archived: true })
  const orders = q.createTopic(portal.id, 'Orders')
  q.createItem({ project_id: portal.id, topic_id: orders.id, title: 'In the Topic' })
  q.createItem({ project_id: portal.id, title: 'Quick' })
  q.createItem({ project_id: own.id, title: 'Mine' })

  const tree = q.readTree()
  assert.deepEqual(names(tree.accounts), ['Client'])
  assert.deepEqual(names(tree.unassigned), ['Own'])
  const [project] = tree.accounts[0].projects
  assert.deepEqual(names(tree.accounts[0].projects), ['Portal'])
  assert.deepEqual(names(project.topics), ['Orders'])
  assert.deepEqual(names(project.topics[0].items), ['In the Topic'])
  assert.deepEqual(names(project.looseItems), ['Quick'])
  assert.deepEqual(names(tree.unassigned[0].looseItems), ['Mine'])
  // Its own page still opens an archived project.
  assert.equal(q.getTreeProject(old.id)?.name, 'Old')
})

test('Pickup: Hot projects first, suspended work last, finished work left out', () => {
  const project = (name: string, ...statuses: ('todo' | 'done' | 'suspended')[]) => {
    const { id } = q.createProject({ name })
    for (const status of statuses) q.createItem({ project_id: id, title: status, status })
    return id
  }
  project('B open', 'todo', 'done')
  project('A waiting', 'suspended')
  project('Finished', 'done')
  q.setProjectHot(project('Z hot', 'todo', 'suspended'), true)

  const { active, inactive } = listPickup(q.readTree())
  assert.deepEqual(names(active.map((g) => g.project)), ['Z hot', 'B open'])
  assert.deepEqual(names(inactive.map((g) => g.project)), ['A waiting'])
  // Quick Items show what is suspended only when nothing in them is open.
  assert.deepEqual(names(active[0].sections[0].items), ['todo'])
})

test('Pickup: a Topic with only suspended Items follows the open ones', () => {
  const { id } = q.createProject({ name: 'P' })
  const waiting = q.createTopic(id, 'Waiting')
  const open = q.createTopic(id, 'Open')
  q.createItem({ project_id: id, title: 'quick' })
  q.createItem({ project_id: id, topic_id: waiting.id, title: 'w', status: 'suspended' })
  q.createItem({ project_id: id, topic_id: open.id, title: 'o' })
  const [{ sections }] = listPickup(q.readTree()).active
  assert.deepEqual(sections.map((s) => s.topic?.title ?? 'Quick Items'), ['Open', 'Waiting', 'Quick Items'])
})

test('Progress: each project gets one tile, with the colour of its account', () => {
  const account = q.createAccount('Client')
  const portal = q.createProject({ account_id: account.id, name: 'Portal' })
  const report = q.startTodayProgress()
  const own = q.createProject({ name: 'Own' })
  q.syncProgressEntries(report.id)
  const tiles = q.syncProgressEntries(report.id)
  assert.deepEqual(tiles.map((t) => t.project_id), [portal.id, own.id])
  assert.equal(tiles[0].color, account.color)
  assert.equal(treeProjects(q.readTree()).length, 2)
})

test('two accounts cannot have the same name', () => {
  const account = q.createAccount('Client')
  assert.match(q.accountNameError(' Client ')!, /Client/)
  assert.equal(q.accountNameError('Client', account.id), null)
  assert.equal(q.accountNameError('Client 2'), null)
})
