/** The custom stage and type: a name in the settings, the same on Topics and Items. */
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
const { findCustomNames, optionsFor, renameCustom } = await import('./vaultConfig.ts')
const { createVault } = await import('../vault/registry.ts')

beforeEach(async () => {
  storage.clear()
  const meta = createVault('Test')
  await client.openDatabase(meta.id)
})

const types = (value: string | null) => optionsFor('type', value).map((option) => option.id)
const builtIn = ['bug_fix', 'cr', 'evo']

test('the custom type is offered when it has a name; the one in use always', () => {
  assert.deepEqual(types(null), builtIn)
  assert.deepEqual(types('Formazione'), [...builtIn, 'Formazione'])
  renameCustom('type', 'Riunione')
  assert.deepEqual(types('cr'), [...builtIn, 'Riunione'])
  assert.deepEqual(types('Riunione'), [...builtIn, 'Riunione'])
})

test('it starts from the name most written by hand; a new name reaches Topics and Items', () => {
  const project = q.createProject({ account_id: null, name: 'P' })
  const topic = q.createTopic(project.id, 'T')
  q.updateTopic(topic.id, { topic_type: 'Riunione' })
  const [one, two] = ['1', '2'].map((title) => q.createItem({ project_id: project.id, title }))
  q.updateItem(one.id, { item_type: 'Riunione' })
  q.updateItem(two.id, { item_type: 'Altro' })
  findCustomNames()
  assert.deepEqual(types(null), [...builtIn, 'Riunione'])
  renameCustom('type', ' Meeting ')
  assert.deepEqual(types(null), [...builtIn, 'Meeting'])
  assert.equal(q.getTopic(topic.id)?.topic_type, 'Meeting')
  assert.equal(q.getItem(one.id)?.item_type, 'Meeting')
  assert.equal(q.getItem(two.id)?.item_type, 'Altro')
  // Without a name nothing is offered, also at the next start, and nothing is lost.
  renameCustom('type', '')
  findCustomNames()
  assert.deepEqual(types(null), builtIn)
  assert.equal(q.getItem(one.id)?.item_type, 'Meeting')
})
