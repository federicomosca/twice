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

const client = await import('./client.ts')
const q = await import('./queries.ts')
const { createWorkspace } = await import('../lib/workspaces.ts')

beforeEach(async () => {
  storage.clear()
  const meta = createWorkspace('Test')
  await client.switchDatabaseWorkspace(meta.id, { welcomeIfEmpty: false })
})

function tree(name: string) {
  const project = q.createProject({ account_id: null, name })
  const tema = q.createTema(project.id, 'T')
  const item = q.createItem({ project_id: project.id, tema_id: tema.id, title: 'I' })
  return { project, tema, item }
}

const file = { name: 'a.pdf', content_b64: 'aGk=', size_bytes: 2 }

test('a project change leaves the Topics and Items already there alone', () => {
  const { project, tema, item } = tree('P')
  q.updateProjectSectionFlags(project.id, { project_documents: false })
  assert.equal(q.documentsOn('tema', tema.id), true)
  assert.equal(q.documentsOn('item', item.id), true)

  const later = q.createItem({ project_id: project.id, title: 'new' })
  assert.equal(q.documentsOn('item', later.id), false)
  q.setDocumentsOn('item', later.id, true)
  assert.equal(q.documentsOn('item', later.id), true)

  q.updateProjectSectionFlags(project.id, { project_documents: true })
  assert.equal(q.documentsOn('item', item.id), true)
})

test('the vault switch and a move leave existing children alone', () => {
  const a = tree('A')
  const b = tree('B')
  q.updateProjectSectionFlags(b.project.id, { project_documents: false })
  q.moveTema(a.tema.id, b.project.id)
  assert.equal(q.documentsOn('tema', a.tema.id), true)
  assert.equal(q.documentsOn('item', a.item.id), true)

  const c = tree('C')
  q.updateWorkspaceEntityConfig({ project_documents: false })
  assert.equal(q.documentsOn('item', c.item.id), true)
})

test('the archive lists every document and deletions take their files along', () => {
  const { project, tema, item } = tree('P')
  q.importProjectDocument({ project_id: project.id, ...file })
  q.importEntityDocument({ owner_kind: 'tema', owner_id: tema.id, ...file })
  q.importEntityDocument({ owner_kind: 'item', owner_id: item.id, ...file })
  const note = q.createNote('N')
  q.importNoteDocument({ note_id: note.id, ...file })

  assert.deepEqual(
    q.listDocumentArchive().map((d) => d.source).sort(),
    ['item', 'note', 'project', 'tema'],
  )
  q.deleteTema(tema.id)
  assert.deepEqual(
    q.listDocumentArchive().map((d) => d.source).sort(),
    ['note', 'project'],
  )
  q.deleteProject(project.id)
  assert.deepEqual(q.listDocumentArchive().map((d) => d.source), ['note'])
})

test('a loose document moves where it is linked, turning Documents on there', () => {
  const { project, tema, item } = tree('P')
  q.updateProjectSectionFlags(project.id, { project_documents: false })
  const added = q.createItem({ project_id: project.id, title: 'new' })

  const link = (kind: 'project' | 'tema' | 'item', id: string) => {
    const doc = q.importLooseDocument(file)
    assert.equal(q.listDocumentArchive().filter((d) => d.source === 'loose').length, 1)
    q.linkLooseDocument(doc.id, { kind, id })
    assert.equal(q.getLooseDocument(doc.id), null)
  }
  link('item', added.id)
  assert.equal(q.documentsOn('item', added.id), true)
  link('tema', tema.id)
  link('project', project.id)
  assert.equal(q.getProjectConfig(q.getProject(project.id)!).project_documents, true)
  assert.equal(q.documentsOn('item', item.id), true)

  assert.deepEqual(
    q.listDocumentArchive().map((d) => d.source).sort(),
    ['item', 'project', 'tema'],
  )
})

test('URLs and Local paths follow the project until a Topic or an Item chooses', () => {
  const { project, tema, item } = tree('P')
  assert.equal(q.linksOn('item', item.id, 'path'), true)
  q.updateProjectSectionFlags(project.id, { project_local_paths: false })
  assert.equal(q.linksOn('tema', tema.id, 'path'), false)
  assert.equal(q.linksOn('tema', tema.id, 'url'), true)

  q.setLinksOn('item', item.id, 'url', false)
  assert.equal(q.linksOn('item', item.id, 'url'), false)
  assert.equal(q.linksOn('tema', tema.id, 'url'), true)

  // Adding one turns its section back on.
  q.addEntityLink('item', item.id, 'url', 'https://example.com')
  assert.equal(q.linksOn('item', item.id, 'url'), true)
})
