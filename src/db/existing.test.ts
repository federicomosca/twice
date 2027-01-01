/** A setting for new records, applied to those already there when asked. */
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'

const storage = new Map<string, string>()
const g = globalThis as Record<string, unknown>
g.localStorage = {
  getItem: (k: string) => storage.get(k) ?? null,
  setItem: (k: string, v: string) => void storage.set(k, String(v)),
  removeItem: (k: string) => void storage.delete(k),
}
g.window = { dispatchEvent: () => true }

const client = await import('../test/client.ts')
const q = await import('../test/queries.ts')
const { createVault } = await import('../vault/registry.ts')

beforeEach(async () => {
  storage.clear()
  await client.openDatabase(createVault('Test').id)
  q.write('DELETE FROM projects')
})

function records() {
  const project = q.createProject({ account_id: null, name: 'P' })
  const topic = q.createTopic(project.id, 'T')
  const inTopic = q.createItem({ project_id: project.id, topic_id: topic.id, title: 'A' })
  const loose = q.createItem({ project_id: project.id, title: 'B' })
  return { project, topic, inTopic, loose }
}

test('hidden from the dashboard: only what differs counts, and all of it changes', () => {
  const { topic, inTopic, loose } = records()
  q.updateItem(loose.id, { dashboard_hidden: true })
  const before = q.getItem(inTopic.id)!
  assert.deepEqual(q.countExisting('dashboard_hide_new', true), { projects: 0, topics: 1, items: 1 })

  q.applyToExisting('dashboard_hide_new', true)
  assert.equal(q.getTopic(topic.id)!.dashboard_hidden, true)
  // Nothing else of it changes, not even when it was last edited.
  assert.deepEqual(q.getItem(inTopic.id), { ...before, dashboard_hidden: true })
  assert.deepEqual(q.countExisting('dashboard_hide_new', true), { projects: 0, topics: 0, items: 0 })

  q.applyToExisting('dashboard_hide_new', false)
  assert.equal(q.getItem(loose.id)!.dashboard_hidden, false)
})

test('notes on the dashboard do not touch who is hidden', () => {
  const { topic, inTopic, loose } = records()
  q.updateItem(loose.id, { dashboard_hidden: true })
  assert.deepEqual(q.countExisting('dashboard_show_notes', true), { projects: 0, topics: 1, items: 2 })
  q.applyToExisting('dashboard_show_notes', true)
  assert.equal(q.getTopic(topic.id)!.dashboard_notes, true)
  assert.equal(q.getItem(inTopic.id)!.dashboard_notes, true)
  assert.deepEqual([q.getItem(loose.id)!.dashboard_hidden, q.getItem(loose.id)!.dashboard_notes], [true, true])
})

test('a section turned off everywhere keeps what is in it, and only that section', () => {
  const { project, topic, inTopic, loose } = records()
  const owners = [
    { kind: 'project', id: project.id },
    { kind: 'topic', id: topic.id },
    { kind: 'item', id: inTopic.id },
    { kind: 'item', id: loose.id },
  ] as const
  q.addEntityLink(owners[2], 'url', 'https://example.com')
  q.showSection(owners[3], 'url', false)
  assert.deepEqual(q.countExisting('project_urls', false), { projects: 1, topics: 1, items: 1 })

  q.applyToExisting('project_urls', false)
  q.updateVaultEntityConfig({ project_urls: false })
  for (const owner of owners) {
    assert.equal(q.sectionOn(owner, 'url'), false)
    assert.equal(q.sectionOn(owner, 'path'), true)
  }
  assert.equal(q.countInSection(owners[2], 'url'), 1)

  q.applyToExisting('project_urls', true)
  for (const owner of owners) assert.equal(q.sectionOn(owner, 'url'), true)
})
