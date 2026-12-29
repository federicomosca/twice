/** Books: pages in order, chapters, and links to projects and Topics. */
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { resetDesktop } from '../test/fakeDesktop.ts'

const client = await import('./client.ts')
const q = await import('../test/queries.ts')
const { createVault } = await import('../lib/vaults.ts')

beforeEach(async () => {
  resetDesktop()
  await client.switchDatabaseVault(createVault('Test').id, { welcomeIfEmpty: false })
})

/** The titles of a book, each chapter after its name. */
const outline = (bookId: string) =>
  q.listBookSections(bookId).map(({ chapter, pages }) =>
    [chapter?.title ?? '-', ...pages.map((p) => p.title)].join(' '),
  )

function fill() {
  const book = q.createBook('Book')
  const one = q.createChapter(book.id, 'One')
  const two = q.createChapter(book.id, 'Two')
  const page = (title: string, chapter_id: string | null = null) =>
    q.createBookPage({ title, book_id: book.id, chapter_id }).id
  return { book, one, two, a: page('a'), b: page('b'), c: page('c'), d: page('d', one), e: page('e', one) }
}

test('new pages go last, and a page can move anywhere in its book', () => {
  const { book, one, two, a, c, e } = fill()
  assert.deepEqual(outline(book.id), ['- a b c', 'One d e', 'Two'])

  q.placeBookPage(c, { book_id: book.id, chapter_id: null }, 0)
  q.placeBookPage(a, { book_id: book.id, chapter_id: one }, 1)
  q.placeBookPage(e, { book_id: book.id, chapter_id: two })
  assert.deepEqual(outline(book.id), ['- c b', 'One d a', 'Two e'])

  // Writing in a page does not move it.
  q.updateBookPage(a, { body: 'x' })
  assert.deepEqual(outline(book.id), ['- c b', 'One d a', 'Two e'])
})

test('chapters move and go; their pages stay in the book', () => {
  const { book } = fill()
  const [one, two] = q.listChapters(book.id)
  q.moveChapter(two, 'up')
  q.moveChapter(two, 'up')
  assert.deepEqual(outline(book.id), ['- a b c', 'Two', 'One d e'])
  q.deleteChapter(one)
  assert.deepEqual(outline(book.id), ['- a b c d e', 'Two'])
})

test('a deleted book leaves its pages loose', () => {
  const { book, d } = fill()
  q.updateBook(book.id, { description: 'About', color: '#123456' })
  assert.equal(q.getBook(book.id)?.description, 'About')
  q.deleteBook(book.id)
  assert.equal(q.getBookPage(d)?.book_id, null)
  assert.equal(q.getBookPage(d)?.chapter_id, null)
  assert.deepEqual(client.getDatabase().exec('SELECT * FROM book_chapters'), [])
})

test('a page is linked to projects and Topics, and seen from them', () => {
  const { a } = fill()
  const project = q.createProject({ account_id: null, name: 'P' })
  const topic = q.createTopic(project.id, 'T')
  q.linkBookPage(a, { kind: 'project', id: project.id })
  q.linkBookPage(a, { kind: 'topic', id: topic.id })
  q.linkBookPage(a, { kind: 'topic', id: topic.id })
  assert.deepEqual(q.listBookPageLinks(a).map((l) => l.title), ['P', 'T'])
  assert.deepEqual(q.bookPagesAbout({ kind: 'topic', id: topic.id }).map((p) => p.id), [a])
  q.unlinkBookPage(a, { kind: 'project', id: project.id })
  assert.deepEqual(q.bookPagesAbout({ kind: 'project', id: project.id }), [])
  q.deleteTopic(topic.id)
  assert.deepEqual(q.listBookPageLinks(a), [])
})

test('a document on a page is in the archive, and goes with the page', () => {
  const { a } = fill()
  const loose = q.addDocument({ kind: 'loose' }, { name: 'a.txt', content_b64: 'aGk=', size_bytes: 2 })
  assert.ok(q.listDocumentTargets().some((t) => t.kind === 'book-page' && t.id === a && t.context === 'Book'))
  q.linkLooseDocument(loose.id, { kind: 'book-page', id: a })
  assert.deepEqual(
    q.listDocumentArchive().map((d) => [d.source, d.owner_id, d.name]),
    [['book-page', a, 'a.txt']],
  )
  q.deleteBookPage(a)
  assert.deepEqual(q.listDocumentArchive(), [])
})
