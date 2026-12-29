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
const m = await import('./manual.ts')
const t = await import('./manualTemplates.ts')
const { createWorkspace } = await import('../lib/workspaces.ts')

beforeEach(async () => {
  storage.clear()
  const meta = createWorkspace('Test')
  await client.switchDatabaseWorkspace(meta.id, { welcomeIfEmpty: false })
})

test('a template keeps the chosen names, not what is written in them', () => {
  const to = q.createProject({ account_id: null, name: 'B' })
  t.saveAsTemplate('Portal', { properties: ['Repository', ' '], areas: ['Access', 'Billing'] })
  const [first] = t.listManualTemplates()
  t.updateManualTemplate(first.id, {
    content: { ...first.content, areas: [{ title: 'Access', body: 'How one gets in' }] },
  })
  t.saveAsTemplate('portal', { properties: ['Repository'], areas: ['Access', 'Reports'] })
  const [template, ...others] = t.listManualTemplates()
  assert.equal(others.length, 0)
  t.applyTemplate(to.id, template.id)
  assert.deepEqual(m.listManualFields(to.id).map((f) => [f.name, f.value]), [['Repository', '']])
  assert.deepEqual(
    m.listManualPages(to.id).map((p) => [p.title, p.body]),
    [['Access', 'How one gets in'], ['Reports', '']],
  )
  t.deleteManualTemplate(template.id)
  assert.deepEqual(t.listManualTemplates(), [])
})
