/** Documents of Topics and Items: the switch they inherit and the Documents page. */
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
  const meta = createVault('Test')
  await client.openDatabase(meta.id)
})

function tree(name: string) {
  const project = q.createProject({ account_id: null, name })
  const topic = q.createTopic(project.id, 'T')
  const item = q.createItem({ project_id: project.id, topic_id: topic.id, title: 'I' })
  return { project, topic, item }
}

const file = { name: 'a.pdf', content_b64: 'aGk=', size_bytes: 2 }

test('a project change leaves the Topics and Items already there alone', () => {
  const { project, topic, item } = tree('P')
  q.showSection({ kind: 'project', id: project.id }, 'documents', false)
  assert.equal(q.sectionOn({ kind: 'topic', id: topic.id }, 'documents'), true)
  assert.equal(q.sectionOn({ kind: 'item', id: item.id }, 'documents'), true)

  const later = q.createItem({ project_id: project.id, title: 'new' })
  assert.equal(q.sectionOn({ kind: 'item', id: later.id }, 'documents'), false)
  q.showSection({ kind: 'item', id: later.id }, 'documents', true)
  assert.equal(q.sectionOn({ kind: 'item', id: later.id }, 'documents'), true)

  q.showSection({ kind: 'project', id: project.id }, 'documents', true)
  assert.equal(q.sectionOn({ kind: 'item', id: item.id }, 'documents'), true)
})

test('the switches of the vault are for new projects only', () => {
  const { project, item } = tree('Before')
  // An older project, without choices of its own.
  q.updateProject(project.id, { config_json: '' })
  const shown = (kind: 'project' | 'topic' | 'item', id: string) =>
    (['url', 'path', 'documents'] as const).map((section) => q.sectionOn({ kind, id }, section))

  q.updateVaultEntityConfig({ project_urls: false, project_documents: false })
  assert.deepEqual(shown('project', project.id), [true, true, true])
  assert.deepEqual(shown('item', item.id), [true, true, true])
  const later = q.createItem({ project_id: project.id, title: 'later' })
  assert.deepEqual(shown('item', later.id), [true, true, true])

  const after = tree('After')
  assert.deepEqual(shown('project', after.project.id), [false, true, false])
  assert.deepEqual(shown('item', after.item.id), [false, true, false])

  // Nor does turning them on change the projects without.
  q.updateVaultEntityConfig({ project_urls: true, project_documents: true })
  assert.deepEqual(shown('project', after.project.id), [false, true, false])
})

test('the archive lists every document and deletions take their files along', () => {
  const { project, topic, item } = tree('P')
  q.addDocument({ kind: 'project', id: project.id }, file)
  q.addDocument({ kind: 'topic', id: topic.id }, file)
  q.addDocument({ kind: 'item', id: item.id }, file)
  const note = q.createNote('N')
  q.addDocument({ kind: 'note', id: note.id }, file)

  assert.deepEqual(
    q.listDocumentArchive().map((d) => d.source).sort(),
    ['item', 'note', 'project', 'topic'],
  )
  q.deleteTopic(topic.id)
  assert.deepEqual(
    q.listDocumentArchive().map((d) => d.source).sort(),
    ['note', 'project'],
  )
  q.deleteProject(project.id)
  assert.deepEqual(q.listDocumentArchive().map((d) => d.source), ['note'])
})

test('a loose document moves where it is linked, turning Documents on there', () => {
  const { project, topic, item } = tree('P')
  q.showSection({ kind: 'project', id: project.id }, 'documents', false)
  const added = q.createItem({ project_id: project.id, title: 'new' })

  const link = (kind: 'project' | 'topic' | 'item', id: string) => {
    const doc = q.addDocument({ kind: 'loose' }, file)
    assert.equal(q.listDocumentArchive().filter((d) => d.source === 'loose').length, 1)
    q.moveDocument('loose', doc.id, { kind, id })
    assert.equal(q.getDocument('loose', doc.id), null)
  }
  link('item', added.id)
  assert.equal(q.sectionOn({ kind: 'item', id: added.id }, 'documents'), true)
  link('topic', topic.id)
  link('project', project.id)
  assert.equal(q.getProjectConfig(q.getProject(project.id)!).project_documents, true)
  assert.equal(q.sectionOn({ kind: 'item', id: item.id }, 'documents'), true)

  assert.deepEqual(
    q.listDocumentArchive().map((d) => d.source).sort(),
    ['item', 'project', 'topic'],
  )
})

test('URLs and Local paths of a project are for its new Topics and Items only', () => {
  const { project, topic, item } = tree('P')
  const on = (kind: 'project' | 'topic' | 'item', id: string) => q.sectionOn({ kind, id }, 'url')

  q.showSection({ kind: 'project', id: project.id }, 'url', false)
  assert.equal(on('project', project.id), false)
  assert.equal(on('topic', topic.id), true)
  assert.equal(on('item', item.id), true)
  assert.equal(q.sectionOn({ kind: 'project', id: project.id }, 'path'), true)

  const later = q.createItem({ project_id: project.id, title: 'later' })
  assert.equal(on('item', later.id), false)
  q.showSection({ kind: 'project', id: project.id }, 'url', true)
  assert.equal(on('item', later.id), false)

  // Adding one turns its section back on.
  q.addEntityLink({ kind: 'item', id: later.id }, 'url', 'https://example.com')
  assert.equal(on('item', later.id), true)
})
