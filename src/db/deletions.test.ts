/** Deleting something takes what belongs to it, and nothing else. */
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { resetDesktop } from '../test/fakeDesktop.ts'

const client = await import('./client.ts')
const q = await import('../test/queries.ts')
const knowledge = await import('./knowledge.ts')
const people = await import('./people.ts')
const time = await import('./timeAndActivity.ts')
const { createVault } = await import('../lib/vaults.ts')

const count = (table: string): number =>
  Number(client.getDatabase().exec(`SELECT COUNT(*) FROM ${table}`)[0].values[0][0])

/** Each kind of owned row, with the ids its owner can have. */
const OWNED: [table: string, owner: string, owners: string][] = [
  ['topics', 'project_id', 'SELECT id FROM projects'],
  ['items', 'project_id', 'SELECT id FROM projects'],
  ['items', 'topic_id', 'SELECT id FROM topics'],
  ['notes', 'project_id', 'SELECT id FROM projects'],
  ['time_entries', 'item_id', 'SELECT id FROM items'],
  ['time_entries', 'topic_id', 'SELECT id FROM topics'],
  ['progress_entries', 'progress_report_id', 'SELECT id FROM progress_reports'],
  ['progress_entries', 'project_id', 'SELECT id FROM projects'],
  ['book_pages', 'book_id', 'SELECT id FROM books'],
  ['book_pages', 'chapter_id', 'SELECT id FROM book_chapters'],
  ['book_chapters', 'book_id', 'SELECT id FROM books'],
  ['book_page_links', 'page_id', 'SELECT id FROM book_pages'],
  ['book_page_documents', 'page_id', 'SELECT id FROM book_pages'],
  ['project_documents', 'project_id', 'SELECT id FROM projects'],
  ['note_documents', 'note_id', 'SELECT id FROM notes'],
  ['item_relations', 'item_a_id', 'SELECT id FROM items'],
  ['item_relations', 'item_b_id', 'SELECT id FROM items'],
  ['knowledge_pages', 'project_id', 'SELECT id FROM projects'],
  ['knowledge_fields', 'project_id', 'SELECT id FROM projects'],
  ['knowledge_page_topics', 'page_id', 'SELECT id FROM knowledge_pages'],
  ...['entity_links', 'entity_documents', 'assignments', 'book_page_links'].map(
    (table): [string, string, string] => [
      table,
      `owner_kind || ':' || owner_id`,
      `SELECT 'project:' || id FROM projects UNION SELECT 'topic:' || id FROM topics
       UNION SELECT 'item:' || id FROM items`,
    ],
  ),
]

function assertNothingLeftBehind(): void {
  for (const [table, owner, owners] of OWNED) {
    const [left] = client
      .getDatabase()
      .exec(`SELECT ${owner} FROM ${table} WHERE ${owner} NOT IN (${owners})`)
    assert.equal(left, undefined, `${table}: rows without their ${owner}`)
  }
}

const file = { name: 'a.txt', content_b64: 'aGVsbG8=', size_bytes: 5 }

/** Two projects with one of everything, so that the second shows what must stay. */
function fill() {
  const me = { ...people.newPerson(true), name: 'Anna' }
  people.savePeople([me])
  const filled = ['One', 'Two'].map((name) => {
    const account = q.createAccount(name)
    const project = q.createProject({ account_id: account.id, name })
    const topic = q.createTopic(project.id, name)
    const inTopic = q.createItem({ project_id: project.id, topic_id: topic.id, title: 'A' })
    const quick = q.createItem({ project_id: project.id, title: 'B' })
    const note = q.createNote(name, '', project.id)
    const book = q.createBook(name)
    const bookPage = q.createBookPage({
      title: name,
      book_id: book.id,
      chapter_id: q.createChapter(book.id, 'Chapter'),
      source_item_id: inTopic.id,
    })
    q.linkBookPage(bookPage.id, { kind: 'project', id: project.id })
    q.linkBookPage(bookPage.id, { kind: 'topic', id: topic.id })
    q.addDocument({ kind: 'book-page', id: bookPage.id }, file)
    q.addItemRelation(inTopic.id, quick.id)
    q.addEntityLink('project', project.id, 'url', 'https://example.com')
    q.addEntityLink('topic', topic.id, 'url', 'https://example.com')
    q.addEntityLink('item', inTopic.id, 'path', 'C:\\work')
    q.addDocument({ kind: 'project', id: project.id }, file)
    q.addDocument({ kind: 'note', id: note.id }, file)
    q.addDocument({ kind: 'topic', id: topic.id }, file)
    q.addDocument({ kind: 'item', id: inTopic.id }, file)
    people.setAssignee('topic', topic.id, me.id, true)
    people.setAssignee('item', inTopic.id, me.id, true)
    const day = { started_at: '2026-03-02T09:00:00', ended_at: '2026-03-02T10:00:00' }
    time.createTimeEntry({ kind: 'item', id: inTopic.id }, day)
    time.createTimeEntry({ kind: 'topic', id: topic.id }, day)
    const page = knowledge.createKnowledgePage(project.id, 'Area')
    knowledge.linkTopic(page.id, topic.id)
    knowledge.createKnowledgeField(project.id, 'Server', 'x')
    return { account, project, topic, inTopic, quick, note, book, bookPage }
  })
  q.syncProgressEntries(q.getOrCreateTodayProgress().report.id)
  assert.equal(count('progress_entries'), 2)
  return filled
}

beforeEach(async () => {
  resetDesktop()
  await client.switchDatabaseVault(createVault('Test').id, { welcomeIfEmpty: false })
})

test('a project goes with all it holds; its notes stay', () => {
  const [one, two] = fill()
  q.deleteProject(one.project.id)
  assertNothingLeftBehind()
  for (const table of ['projects', 'topics', 'project_documents', 'knowledge_pages', 'knowledge_fields', 'progress_entries'])
    assert.equal(count(table), 1, table)
  assert.equal(count('items'), 2)
  assert.equal(count('time_entries'), 2)
  assert.equal(count('entity_links'), 3)
  assert.equal(q.getNote(one.note.id)?.project_id, null)
  assert.equal(q.getNote(two.note.id)?.project_id, two.project.id)
  assert.ok(q.getAccount(one.account.id))
  assert.ok(q.getBookPage(one.bookPage.id))
})

test('a Topic goes with its Items; the rest of the project stays', () => {
  const [one] = fill()
  q.deleteTopic(one.topic.id)
  assertNothingLeftBehind()
  assert.equal(q.getItem(one.inTopic.id), null)
  assert.ok(q.getItem(one.quick.id))
  assert.ok(q.getProject(one.project.id))
  assert.equal(count('time_entries'), 2)
})

test('an Item goes alone, and leaves its page in Books', () => {
  const [one] = fill()
  q.deleteItem(one.inTopic.id)
  assertNothingLeftBehind()
  assert.ok(q.getTopic(one.topic.id))
  assert.ok(q.getItem(one.quick.id))
  assert.ok(q.getBookPage(one.bookPage.id))
})

test('a note goes with its documents, a book leaves its pages', () => {
  const [one, two] = fill()
  q.deleteNote(one.note.id)
  q.deleteBook(two.book.id)
  assertNothingLeftBehind()
  assert.equal(count('note_documents'), 1)
  assert.equal(q.getBookPage(two.bookPage.id)?.book_id, null)
})

test('deleting an account keeps its projects', () => {
  const [one] = fill()
  q.deleteAccount(one.account.id)
  assertNothingLeftBehind()
  assert.equal(q.getProject(one.project.id)?.account_id, null)
  assert.ok(q.getItem(one.inTopic.id))
  assert.equal(q.getNote(one.note.id)?.project_id, one.project.id)
})
