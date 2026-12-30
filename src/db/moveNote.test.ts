/** “Move to…”: a note leaves Notes with its text, its documents and the links to it. */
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

const file = { name: 'a.pdf', file_id: 'f1', size_bytes: 2 }

function noteWithDocument(title = 'Server') {
  const note = q.createNote(title, 'How to reach it')
  q.addDocument({ kind: 'note', id: note.id }, file)
  return note
}

test('a note becomes the last page of a chapter, with its documents and the links to it', () => {
  const book = q.createBook('Handbook')
  const chapter_id = q.createChapter(book.id, 'Servers')
  q.createBookPage({ title: 'First', book_id: book.id, chapter_id })
  const note = noteWithDocument()
  const link = `see [Server](twice://note/${note.id})`
  const project = q.createProject({ account_id: null, name: 'P' })
  q.updateProject(project.id, { summary: link })
  const item = q.createItem({ project_id: project.id, title: 'I' })
  q.updateItem(item.id, { body: link })
  const progress = q.startTodayProgress().id
  q.updateProgressEntry(q.syncProgressEntries(progress)[0].id, { notes: link })

  const page = q.moveNote(note, { kind: 'book', book_id: book.id, chapter_id })
  assert.equal(page.kind, 'book-page')
  const id = 'id' in page ? page.id : ''
  assert.deepEqual(q.listBookSections(book.id)[1].pages.map((p) => p.title), ['First', 'Server'])
  assert.equal(q.getBookPage(id)?.body, 'How to reach it')
  assert.deepEqual(q.listDocuments({ kind: 'book-page', id }).map((d) => d.name), ['a.pdf'])
  assert.equal(q.getNote(note.id), null)
  assert.equal(q.countRows('note_documents'), 0)
  const moved = `see [Server](twice://book-page/${id})`
  assert.equal(q.getProject(project.id)?.summary, moved)
  assert.equal(q.getItem(item.id)?.body, moved)
  assert.equal(q.syncProgressEntries(progress)[0].notes, moved)
})

test('a note goes at the end of an area, its documents to the project', () => {
  const project = q.createProject({ account_id: null, name: 'P' })
  const area = q.createKnowledgePage(project.id, 'Network', 'Before')
  const to = { kind: 'area', pageId: area.id } as const
  assert.deepEqual(q.moveNote(noteWithDocument(), to), {
    kind: 'knowledge',
    id: project.id,
    pageId: area.id,
  })
  // The name of a Daily Note is only its day.
  q.moveNote(q.createNote('2026-12-14 Daily Note', 'After'), to)
  assert.equal(
    q.getKnowledgePage(area.id)?.body,
    'Before\n\n## Server\n\nHow to reach it\n\nAfter',
  )
  assert.deepEqual(q.listDocuments({ kind: 'project', id: project.id }).map((d) => d.name), ['a.pdf'])
  assert.equal(q.countRows('notes'), 0)
})

test('a note becomes a new area, after the others', () => {
  const project = q.createProject({ account_id: null, name: 'P' })
  q.createKnowledgePage(project.id, 'Network')
  q.moveNote(noteWithDocument(), { kind: 'new-area', projectId: project.id, title: 'Machines' })
  assert.deepEqual(
    q.listKnowledgePages(project.id).map((p) => [p.title, p.body]),
    [['Network', ''], ['Machines', 'How to reach it']],
  )
})

test('what is kept from an Item is a copy, and leads back to it', () => {
  const project = q.createProject({ account_id: null, name: 'P' })
  const { id } = q.createItem({ project_id: project.id, title: 'Fix [urgent]' })
  q.updateItem(id, { body: 'Renew them in May' })
  const { title, body } = q.getItem(id)!
  const source = { kind: 'item', id } as const
  const text = { title, body, source }

  const page = q.placeText(text, { kind: 'new-book', title: 'Certificates' })
  const copy = q.getBookPage(page.id)
  assert.equal(q.getBook(copy!.book_id!)?.title, 'Certificates')
  assert.deepEqual([copy?.title, copy?.body, copy?.source_item_id], [title, body, id])

  assert.deepEqual(q.bookPagesAbout(source).map((p) => p.id), [page.id])

  const link = `[Fix \\[urgent\\]](twice://item/${id})`
  const area = q.placeText(text, { kind: 'new-area', projectId: project.id, title: 'Servers' })
  const pageId = 'pageId' in area ? area.pageId! : ''
  assert.equal(q.getKnowledgePage(pageId)?.body, `${link}\n\n${body}`)
  q.updateKnowledgePage(pageId, { body: 'Before' })
  q.placeText(text, { kind: 'area', pageId })
  assert.equal(q.getKnowledgePage(pageId)?.body, `Before\n\n## ${link}\n\n${body}`)
  assert.equal(q.getItem(id)?.body, body)
  assert.deepEqual(q.knowledgePagesCiting(source).map((p) => p.id), [pageId])
})

test('what is kept from a Topic is linked to it', () => {
  const project = q.createProject({ account_id: null, name: 'P' })
  const { id } = q.createTopic(project.id, 'Network')
  const source = { kind: 'topic', id } as const
  const text = { title: 'Network', body: 'Two switches', source }

  const page = q.placeText(text, { kind: 'new-book', title: 'Servers' })
  assert.deepEqual(q.bookPagesAbout(source).map((p) => p.id), [page.id])

  q.placeText(text, { kind: 'new-area', projectId: project.id, title: 'Machines' })
  const [area] = q.listKnowledgePages(project.id)
  assert.equal(area.body, 'Two switches')
  assert.deepEqual(q.listPageTopics(area.id).map((t) => t.id), [id])
  assert.equal(q.shouldAskForKnowledge(id), false)
})
