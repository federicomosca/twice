/** The quick search finds what is written in a record, not only its name. */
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
const { buildHits, rankHits } = await import('./quickSearch.ts')

beforeEach(async () => {
  storage.clear()
  const meta = createVault('Test')
  await client.openDatabase(meta.id)
})

const search = (query: string) =>
  rankHits(buildHits(q.readTree()), query, 10).map((hit) => hit.title)

test('a text is found by its words in any order, after the titles', () => {
  const book = q.createBook('Back-end')
  q.createBookPage({ title: 'Login', body: 'The certificate had expired', book_id: book.id })
  q.createNote('Call', 'Renew the certificate')
  q.createNote('Certificate')
  assert.equal(search('certificate')[0], 'Certificate')
  assert.deepEqual(search('certificate').sort(), ['Call', 'Certificate', 'Login'])
  assert.deepEqual(search('expired certificate'), ['Login'])
})

test('the note of today is found', () => {
  q.saveTodayNote('Ask about the firewall')
  assert.equal(search('firewall').length, 1)
})

test('the address of a link is not text', () => {
  q.createNote('Plan', 'See [Server](twice://topic/abc)')
  assert.deepEqual(search('server'), ['Plan'])
  assert.deepEqual(search('topic'), [])
})

test('the notes of accounts, projects, Topics and Items are found, after what was kept', () => {
  const account = q.createAccount('A')
  q.updateAccount(account.id, { notes: 'proxy' })
  const project = q.createProject({ account_id: account.id, name: 'P' })
  q.updateProject(project.id, { summary: 'proxy' })
  q.createTopic(project.id, 'T', 'proxy')
  const item = q.createItem({ project_id: project.id, title: 'I' })
  q.updateItem(item.id, { body: 'proxy' })
  q.createBookPage({ title: 'B', body: 'proxy', book_id: q.createBook('Servers').id })
  assert.deepEqual(search('proxy'), ['B', 'A', 'P', 'T', 'I'])
})
