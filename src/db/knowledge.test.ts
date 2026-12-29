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
const m = await import('./knowledge.ts')
const { createVault } = await import('../lib/vaults.ts')

const closed: string[] = []

beforeEach(async () => {
  storage.clear()
  closed.length = 0
  q.topicClosed.notify = (id) => void closed.push(id)
  const meta = createVault('Test')
  await client.switchDatabaseVault(meta.id, { welcomeIfEmpty: false })
})

function tree() {
  const project = q.createProject({ account_id: null, name: 'P' })
  const topic = q.createTopic(project.id, 'Web [API]')
  const item = q.createItem({ project_id: project.id, topic_id: topic.id, title: 'I' })
  return { project, topic, item }
}

test('the last Item done closes the Topic once', () => {
  const { topic, item } = tree()
  q.updateItem(item.id, { status: 'done' })
  q.updateItem(item.id, { status: 'todo' })
  q.updateItem(item.id, { status: 'done' })
  assert.deepEqual(closed, [topic.id])
})

test('a piece added to an area links its Topic', () => {
  const { project, topic } = tree()
  assert.equal(m.shouldAskForKnowledge(topic.id), true)
  const area = m.createKnowledgePage(project.id, 'Sync', 'Before')
  m.addTopicToKnowledge(area.id, topic.id, 'The CRM calls the web API.')
  const body = m.getKnowledgePage(area.id)!.body
  assert.equal(body, 'Before\n\nThe CRM calls the web API.')
  assert.deepEqual(m.listPageTopics(area.id), [{ id: topic.id, title: 'Web [API]' }])
  assert.deepEqual(m.knowledgePagesCiting(topic.id).map((p) => p.id), [area.id])
  assert.equal(m.shouldAskForKnowledge(topic.id), false)
  m.unlinkTopic(area.id, topic.id)
  assert.deepEqual(m.knowledgePagesCiting(topic.id), [])
  m.updateKnowledgePage(area.id, { body: `See [x](twice://topic/${topic.id})` })
  assert.equal(m.shouldAskForKnowledge(topic.id), false)
})

test('fields are named freely, keep their order and count as Knowledge', () => {
  const { project } = tree()
  const repo = m.createKnowledgeField(project.id)
  assert.deepEqual(m.listProjectsWithKnowledge(), [])
  m.createKnowledgeField(project.id, 'Access', 'Team safe')
  m.updateKnowledgeField(repo, { name: 'Repo' })
  m.updateKnowledgeField(repo, { value: 'GitLab' })
  assert.deepEqual(m.listKnowledgeFields(project.id).map((f) => [f.name, f.value]), [
    ['Repo', 'GitLab'],
    ['Access', 'Team safe'],
  ])
  assert.deepEqual(m.listProjectsWithKnowledge().map((p) => p.projectId), [project.id])
  m.deleteKnowledgeField(repo)
  assert.equal(m.listKnowledgeFields(project.id).length, 1)
  q.deleteProject(project.id)
  assert.deepEqual(m.listKnowledgeFields(project.id), [])
})

test('“Not needed” is remembered, and areas go with their project', () => {
  const { project, topic } = tree()
  m.createKnowledgePage(project.id, 'A')
  m.createKnowledgePage(project.id, 'B')
  assert.deepEqual(m.listKnowledgePages(project.id).map((p) => p.title), ['A', 'B'])
  m.skipKnowledgeFor(topic.id)
  assert.equal(m.shouldAskForKnowledge(topic.id), false)
  q.deleteProject(project.id)
  assert.deepEqual(m.listAllKnowledgePages(), [])
})
