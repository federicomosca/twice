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

const client = await import('./client.ts')
const q = await import('../test/queries.ts')
const res = await import('./resources.ts')
const { createWorkspace } = await import('../lib/workspaces.ts')

beforeEach(async () => {
  storage.clear()
  const meta = createWorkspace('Test')
  await client.switchDatabaseWorkspace(meta.id, { welcomeIfEmpty: false })
})

test('a project gathers what is on its Topics and Items, and spots copies', () => {
  const project = q.createProject({ account_id: null, name: 'P' })
  const tema = q.createTema(project.id, 'T')
  const item = q.createItem({ project_id: project.id, tema_id: tema.id, title: 'I' })
  const first = q.addEntityLink('project', project.id, 'url', 'https://Example.com/app/')
  const copy = q.addEntityLink('item', item.id, 'url', 'example.com/app')
  q.addEntityLink('tema', tema.id, 'path', 'C:/work')
  assert.deepEqual(
    res.listProjectResources(project.id).map((r) => [r.kind, r.owner]),
    [['url', 'project'], ['path', 'tema'], ['url', 'item']],
  )
  assert.equal(res.duplicateOfLink(first.id), null)
  assert.equal(res.duplicateOfLink(copy.id)?.id, first.id)
  // Added later on the project, it is the copy, wherever it is listed.
  client.getDatabase().run(`UPDATE entity_links SET created_at = '2030' WHERE id = '${first.id}'`)
  assert.equal(res.duplicateOfLink(first.id)?.id, copy.id)
  assert.equal(res.duplicateOfLink(copy.id), null)
  q.addDocument({ kind: 'project', id: project.id }, { name: 'a.txt', content_b64: 'aGk=', size_bytes: 2 })
  assert.equal(res.findSameDocument('item', item.id, 'aGk=')?.owner, 'project')
  assert.equal(res.findSameDocument('item', item.id, 'bm8='), null)
})
