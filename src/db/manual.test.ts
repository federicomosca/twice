/** Knowledge of a project: areas, Topics cited, and the question on closing. */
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
const { createWorkspace } = await import('../lib/workspaces.ts')

const closed: string[] = []

beforeEach(async () => {
  storage.clear()
  closed.length = 0
  q.topicClosed.notify = (id) => void closed.push(id)
  const meta = createWorkspace('Test')
  await client.switchDatabaseWorkspace(meta.id, { welcomeIfEmpty: false })
})

function tree() {
  const project = q.createProject({ account_id: null, name: 'P' })
  const tema = q.createTema(project.id, 'Web [API]')
  const item = q.createItem({ project_id: project.id, tema_id: tema.id, title: 'I' })
  return { project, tema, item }
}

test('the last Item done closes the Topic once', () => {
  const { tema, item } = tree()
  q.updateItem(item.id, { status: 'done' })
  q.updateItem(item.id, { status: 'todo' })
  q.updateItem(item.id, { status: 'done' })
  assert.deepEqual(closed, [tema.id])
})

test('a piece added to an area links its Topic', () => {
  const { project, tema } = tree()
  assert.equal(m.shouldAskForManual(tema.id), true)
  const area = m.createManualPage(project.id, 'Sync', 'Before')
  m.addTopicToManual(area.id, tema.id, 'The CRM calls the web API.')
  const body = m.getManualPage(area.id)!.body
  assert.equal(body, 'Before\n\nThe CRM calls the web API.')
  assert.deepEqual(m.listPageTopics(area.id), [{ id: tema.id, title: 'Web [API]' }])
  assert.deepEqual(m.manualPagesCiting(tema.id).map((p) => p.id), [area.id])
  assert.equal(m.shouldAskForManual(tema.id), false)
  m.unlinkTopic(area.id, tema.id)
  assert.deepEqual(m.manualPagesCiting(tema.id), [])
  m.updateManualPage(area.id, { body: `See [x](twice://tema/${tema.id})` })
  assert.equal(m.shouldAskForManual(tema.id), false)
})

test('fields are named freely, keep their order and count as Knowledge', () => {
  const { project } = tree()
  const repo = m.createManualField(project.id)
  assert.deepEqual(m.listProjectsWithManual(), [])
  m.createManualField(project.id, 'Access', 'Team safe')
  m.updateManualField(repo, { name: 'Repo' })
  m.updateManualField(repo, { value: 'GitLab' })
  assert.deepEqual(m.listManualFields(project.id).map((f) => [f.name, f.value]), [
    ['Repo', 'GitLab'],
    ['Access', 'Team safe'],
  ])
  assert.deepEqual(m.listProjectsWithManual().map((p) => p.projectId), [project.id])
  m.deleteManualField(repo)
  assert.equal(m.listManualFields(project.id).length, 1)
  q.deleteProject(project.id)
  assert.deepEqual(m.listManualFields(project.id), [])
})

test('“Not needed” is remembered, and areas go with their project', () => {
  const { project, tema } = tree()
  m.createManualPage(project.id, 'A')
  m.createManualPage(project.id, 'B')
  assert.deepEqual(m.listManualPages(project.id).map((p) => p.title), ['A', 'B'])
  m.skipManualFor(tema.id)
  assert.equal(m.shouldAskForManual(tema.id), false)
  q.deleteProject(project.id)
  assert.deepEqual(m.listAllManualPages(), [])
})
