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
const res = await import('./resources.ts')
const { createVault } = await import('../vault/registry.ts')

beforeEach(async () => {
  storage.clear()
  const meta = createVault('Test')
  await client.openDatabase(meta.id)
})

test('a project gathers what is on its Topics and Items, and spots copies', () => {
  const project = q.createProject({ account_id: null, name: 'P' })
  const topic = q.createTopic(project.id, 'T')
  const item = q.createItem({ project_id: project.id, topic_id: topic.id, title: 'I' })
  const first = q.addEntityLink({ kind: 'project', id: project.id }, 'url', 'https://Example.com/app/')
  const copy = q.addEntityLink({ kind: 'item', id: item.id }, 'url', 'example.com/app')
  q.addEntityLink({ kind: 'topic', id: topic.id }, 'path', 'C:/work')
  assert.deepEqual(
    res.listProjectResources(project.id).map((r) => [r.kind, r.owner]),
    [['url', 'project'], ['path', 'topic'], ['url', 'item']],
  )
  assert.equal(res.duplicateOfLink(first.id), null)
  assert.equal(res.duplicateOfLink(copy.id)?.id, first.id)
  // Added later on the project, it is the copy, wherever it is listed.
  client.getDatabase().run(`UPDATE entity_links SET created_at = '2030' WHERE id = '${first.id}'`)
  assert.equal(res.duplicateOfLink(first.id)?.id, copy.id)
  assert.equal(res.duplicateOfLink(copy.id), null)
  const file_id = q.insertRow('files', { key: 'k', sha256: 'same' })
  q.addDocument({ kind: 'project', id: project.id }, { name: 'a.txt', file_id, size_bytes: 2 })
  assert.equal(res.findSameDocument({ kind: 'item', id: item.id }, 'same')?.owner, 'project')
  assert.equal(res.findSameDocument({ kind: 'item', id: item.id }, 'other'), null)
})
