/** Deleting something takes what belongs to it, and nothing else. */
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { resetDesktop } from '../test/fakeDesktop.ts'

const client = await import('./client.ts')
const q = await import('./queries.ts')
const manual = await import('./manual.ts')
const people = await import('./people.ts')
const time = await import('./timeAndActivity.ts')
const { createWorkspace } = await import('../lib/workspaces.ts')

const count = (table: string): number =>
  Number(client.getDatabase().exec(`SELECT COUNT(*) FROM ${table}`)[0].values[0][0])

/** Each kind of owned row, with the ids its owner can have. */
const OWNED: [table: string, owner: string, owners: string][] = [
  ['temi', 'project_id', 'SELECT id FROM projects'],
  ['items', 'project_id', 'SELECT id FROM projects'],
  ['items', 'tema_id', 'SELECT id FROM temi'],
  ['notes', 'project_id', 'SELECT id FROM projects'],
  ['time_entries', 'item_id', 'SELECT id FROM items'],
  ['time_entries', 'tema_id', 'SELECT id FROM temi'],
  ['sal_entries', 'sal_id', 'SELECT id FROM sals'],
  ['sal_entries', 'project_id', 'SELECT id FROM projects'],
  ['lessons', 'book_id', 'SELECT id FROM books'],
  ['project_documents', 'project_id', 'SELECT id FROM projects'],
  ['note_documents', 'note_id', 'SELECT id FROM notes'],
  ['item_relations', 'item_a_id', 'SELECT id FROM items'],
  ['item_relations', 'item_b_id', 'SELECT id FROM items'],
  ['manual_pages', 'project_id', 'SELECT id FROM projects'],
  ['manual_fields', 'project_id', 'SELECT id FROM projects'],
  ['manual_page_topics', 'page_id', 'SELECT id FROM manual_pages'],
  ...['entity_links', 'entity_documents', 'assignments'].map(
    (table): [string, string, string] => [
      table,
      `owner_kind || ':' || owner_id`,
      `SELECT 'project:' || id FROM projects UNION SELECT 'tema:' || id FROM temi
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
    const tema = q.createTema(project.id, name)
    const inTema = q.createItem({ project_id: project.id, tema_id: tema.id, title: 'A' })
    const quick = q.createItem({ project_id: project.id, title: 'B' })
    const note = q.createNote(name, '', project.id)
    const book = q.createBook(name)
    const lesson = q.createLesson({ title: name, book_id: book.id, source_item_id: inTema.id })
    q.addItemRelation(inTema.id, quick.id)
    q.addEntityLink('project', project.id, 'url', 'https://example.com')
    q.addEntityLink('tema', tema.id, 'url', 'https://example.com')
    q.addEntityLink('item', inTema.id, 'path', 'C:\\work')
    q.importProjectDocument({ ...file, project_id: project.id })
    q.importNoteDocument({ ...file, note_id: note.id })
    q.importEntityDocument({ ...file, owner_kind: 'tema', owner_id: tema.id })
    q.importEntityDocument({ ...file, owner_kind: 'item', owner_id: inTema.id })
    people.setAssignee('tema', tema.id, me.id, true)
    people.setAssignee('item', inTema.id, me.id, true)
    const day = { started_at: '2026-03-02T09:00:00', ended_at: '2026-03-02T10:00:00' }
    time.createTimeEntry({ kind: 'item', id: inTema.id }, day)
    time.createTimeEntry({ kind: 'tema', id: tema.id }, day)
    const page = manual.createManualPage(project.id, 'Area')
    manual.linkTopic(page.id, tema.id)
    manual.createManualField(project.id, 'Server', 'x')
    return { account, project, tema, inTema, quick, note, book, lesson }
  })
  q.syncSalEntries(q.getOrCreateTodaySal().sal.id)
  assert.equal(count('sal_entries'), 2)
  return filled
}

beforeEach(async () => {
  resetDesktop()
  await client.switchDatabaseWorkspace(createWorkspace('Test').id, { welcomeIfEmpty: false })
})

test('a project goes with all it holds; its notes stay', () => {
  const [one, two] = fill()
  q.deleteProject(one.project.id)
  assertNothingLeftBehind()
  for (const table of ['projects', 'temi', 'project_documents', 'manual_pages', 'manual_fields', 'sal_entries'])
    assert.equal(count(table), 1, table)
  assert.equal(count('items'), 2)
  assert.equal(count('time_entries'), 2)
  assert.equal(count('entity_links'), 3)
  assert.equal(q.getNote(one.note.id)?.project_id, null)
  assert.equal(q.getNote(two.note.id)?.project_id, two.project.id)
  assert.ok(q.getAccount(one.account.id))
  assert.ok(q.getLesson(one.lesson.id))
})

test('a Topic goes with its Items; the rest of the project stays', () => {
  const [one] = fill()
  q.deleteTema(one.tema.id)
  assertNothingLeftBehind()
  assert.equal(q.getItem(one.inTema.id), null)
  assert.ok(q.getItem(one.quick.id))
  assert.ok(q.getProject(one.project.id))
  assert.equal(count('time_entries'), 2)
})

test('an Item goes alone, and leaves its page in Books', () => {
  const [one] = fill()
  q.deleteItem(one.inTema.id)
  assertNothingLeftBehind()
  assert.ok(q.getTema(one.tema.id))
  assert.ok(q.getItem(one.quick.id))
  assert.ok(q.getLesson(one.lesson.id))
})

test('a note goes with its documents, a book leaves its pages', () => {
  const [one, two] = fill()
  q.deleteNote(one.note.id)
  q.deleteBook(two.book.id)
  assertNothingLeftBehind()
  assert.equal(count('note_documents'), 1)
  assert.equal(q.getLesson(two.lesson.id)?.book_id, null)
})

test('deleting an account keeps its projects', () => {
  const [one] = fill()
  q.deleteAccount(one.account.id)
  assertNothingLeftBehind()
  assert.equal(q.getProject(one.project.id)?.account_id, null)
  assert.ok(q.getItem(one.inTema.id))
  assert.equal(q.getNote(one.note.id)?.project_id, one.project.id)
})
