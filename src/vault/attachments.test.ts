/** What is inside a document must never be lost, whatever stops halfway. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { beforeEach, test } from 'node:test'
import initSqlJs from 'sql.js'
import { attachments, backedUp, backups, disk, exported, failing, launch, resetDesktop, storage } from '../test/fakeDesktop.ts'
import { formatLocalDay } from '../lib/formatDate.ts'

type Client = Awaited<ReturnType<typeof launch>>

const SQL = await initSqlJs()
const bytes = (text: string) => new Uint8Array(new TextEncoder().encode(text))
const text = (content: Uint8Array) => new TextDecoder().decode(content)

beforeEach(resetDesktop)

async function open(): Promise<Client> {
  const client = await launch()
  if ((await client.openDatabase()).firstLaunch) client.startFirstVault(false)
  await client.flushPersist()
  return client
}

async function addFile(client: Client, content: string, name = 'a.txt') {
  const file_id = await client.keepFile(bytes(content), await sha256(content))
  return client.addDocument({ kind: 'loose' }, { name, file_id, size_bytes: content.length })
}
const sha256 = async (content: string) =>
  Buffer.from(await crypto.subtle.digest('SHA-256', bytes(content))).toString('base64')

/** What is inside every loose document, by its name. */
async function readAll(client: Client): Promise<Record<string, string>> {
  const found: Record<string, string> = {}
  for (const doc of client.listDocuments({ kind: 'loose' })) {
    found[doc.name] = await client.readFile(doc.file_id).then(text, () => 'missing')
  }
  return found
}

/** How many are still inside the vault, in the open one and in the saved one. */
function inside(client: Client): number {
  return client.countRows('files WHERE content IS NOT NULL')
}
function savedInside(): number {
  const saved = new SQL.Database(Buffer.from(disk.get('default')!, 'base64'))
  return Number(saved.exec('SELECT count(*) FROM files WHERE content IS NOT NULL')[0].values[0][0])
}

const CONTENTS = { 'one.txt': 'first', 'two.txt': 'second', 'three.txt': 'x'.repeat(200_000) }

/** A vault with its documents still inside, as a browser saves it. */
function vaultFromBrowser(contents: Record<string, string> = CONTENTS): string {
  const db = new SQL.Database()
  db.run(readFileSync(new URL('../test/samples/v4.sql', import.meta.url), 'utf8'))
  db.run('DELETE FROM project_documents; DELETE FROM note_documents; DELETE FROM book_page_documents; DELETE FROM files')
  for (const [name, content] of Object.entries(contents)) {
    const key = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64')
    db.run('INSERT INTO files (id, key, content) VALUES (?, ?, ?)', [name, key, bytes(content)])
    db.run(
      `INSERT INTO loose_documents (id, name, file_id, size_bytes, created_at) VALUES (?, ?, ?, ?, '2026-01-01')`,
      [name, name, name, content.length],
    )
  }
  return Buffer.from(db.export()).toString('base64')
}

test('a new document goes in a file of its own, encrypted, and the vault stays small', async () => {
  const client = await open()
  const before = disk.get('default')!.length
  const content = 'secret '.repeat(50_000)
  const doc = await addFile(client, content)
  await client.flushPersist()
  assert.equal(attachments.size, 1)
  assert.equal(text(attachments.get(`default/${doc.file_id}`)!).includes('secret'), false)
  assert.ok(disk.get('default')!.length < before + 10_000)
  assert.deepEqual(await readAll(await open()), { 'a.txt': content })
})

test('the documents inside a vault leave it', async () => {
  const old = vaultFromBrowser()
  disk.set('default', old)
  const client = await open()
  assert.equal(inside(client), 3)
  assert.deepEqual(await readAll(client), CONTENTS)
  assert.equal(await client.tidyFiles(), 3)
  await client.flushPersist()
  assert.equal(savedInside(), 0)
  assert.ok(disk.get('default')!.length < old.length - 200_000)
  const again = await open()
  assert.deepEqual(await readAll(again), CONTENTS)
  assert.equal(await again.tidyFiles(), 0)
})

test('stopped halfway, nothing is lost and the next launch goes on', async () => {
  disk.set('default', vaultFromBrowser())
  let written = 0
  failing.attachment = () => (++written > 1 ? 'disk full' : null)
  const client = await open()
  await assert.rejects(client.tidyFiles(), /disk full/)
  await client.flushPersist()
  assert.equal(inside(client), 3)
  assert.equal(savedInside(), 3)
  failing.attachment = () => null
  const again = await open()
  assert.deepEqual(await readAll(again), CONTENTS)
  assert.equal(await again.tidyFiles(), 3)
  assert.deepEqual(await readAll(await open()), CONTENTS)
  assert.equal(attachments.size, 3)
})

test('stopped before the last save, the saved vault still has everything', async () => {
  disk.set('default', vaultFromBrowser())
  const client = await open()
  const saved = client.tidyFiles()
  // The disk fills up once every file is written.
  while (attachments.size < 3) await new Promise((resolve) => setImmediate(resolve))
  failing.write = 'disk full'
  await saved
  await client.flushPersist()
  assert.equal(client.getPersistError(), 'disk full')
  assert.equal(savedInside(), 3)
  assert.deepEqual(await readAll(client), CONTENTS)
  failing.write = null
})

test('locked while the documents leave it, a vault goes on the next time', async () => {
  disk.set('default', vaultFromBrowser())
  const client = await open()
  failing.attachment = () => (client.setOpenVault(null), null)
  assert.equal(await client.tidyFiles(), 0)
  failing.attachment = () => null
  const again = await open()
  assert.equal(await again.tidyFiles(), 3)
  assert.deepEqual(await readAll(again), CONTENTS)
})

test('a file that does not read back as it was stays in the vault', async () => {
  disk.set('default', vaultFromBrowser())
  const client = await open()
  const { set } = attachments
  attachments.set = (path, file) => set.call(attachments, path, file.with(20, file[20] ^ 1) as typeof file)
  await assert.rejects(client.tidyFiles())
  attachments.set = set
  assert.equal(inside(client), 3)
  assert.deepEqual(await readAll(client), CONTENTS)
})

test('a missing or damaged file comes back from the backups', async () => {
  const client = await open()
  const { file_id } = await addFile(client, 'content')
  const path = `default/${file_id}`
  await client.flushPersist()
  backedUp.set(file_id, attachments.get(path)!)

  attachments.delete(path)
  assert.equal(await client.bringFilesBack(), 0)
  assert.ok(attachments.has(path))
  attachments.set(path, attachments.get(path)!.with(20, 0).with(21, 0))
  assert.deepEqual(await readAll(client), { 'a.txt': 'content' })

  attachments.delete(path)
  backedUp.clear()
  assert.equal(await client.bringFilesBack(), 1)
  await assert.rejects(client.readFile(file_id), /neither beside the vault nor in its backups/)
})

test('a deleted document can be recovered for as long as a backup has it', async () => {
  const client = await open()
  const doc = await addFile(client, 'content')
  const today = formatLocalDay()
  const dated = (day: string) => `twice.vault.default.sqlite.v5-${day}-100000.b64`
  const deletedOn = (day: string) => client.write('UPDATE files SET deleted_on = :day', { day })
  backups.set(dated('2026-03-01'), '')
  client.deleteDocument('loose', doc.id)

  await client.tidyFiles()
  assert.equal(client.oneRow<{ deleted_on: string }>('SELECT deleted_on FROM files')?.deleted_on, today)
  // The same day as the oldest backup: it can have it.
  deletedOn('2026-03-01')
  await client.tidyFiles()
  assert.equal(attachments.size, 1)
  backups.clear()
  backups.set(dated('2026-03-02'), '')
  // The folder of the backups does not answer: an older one can be there.
  failing.folder = 'folder not found'
  await client.tidyFiles()
  assert.equal(attachments.size, 1)
  failing.folder = null
  await client.tidyFiles()
  assert.equal(attachments.size, 0)
  assert.equal(client.countRows('files'), 0)
})

test('without backups a deleted document goes the day after, once the vault is saved', async () => {
  const client = await open()
  const doc = await addFile(client, 'content')
  await client.flushPersist()
  client.deleteDocument('loose', doc.id)
  await client.tidyFiles()
  assert.equal(attachments.size, 1)
  client.write(`UPDATE files SET deleted_on = '2026-01-01'`)
  failing.write = 'disk full'
  await client.tidyFiles()
  assert.equal(attachments.size, 1)
  failing.write = null
  await client.tidyFiles()
  assert.equal(attachments.size, 0)
})

test('a password, set or changed, does not touch the files', async () => {
  const client = await open()
  await addFile(client, 'content')
  const before = [...attachments.values()]
  await client.enableVaultEncryption('one')
  await client.changeVaultPassword('one', 'two')
  assert.deepEqual([...attachments.values()], before)
  // The keys are in the vault, which now asks for the password.
  const again = await launch()
  storage.clear()
  assert.equal((await again.openDatabase()).locked, true)
  await again.unlockVaultWithPassword('two')
  assert.deepEqual(await readAll(again), { 'a.txt': 'content' })
})

for (const password of [undefined, 'pw']) {
  test(`an exported vault opens on another PC with its documents (${password ?? 'no password'})`, async () => {
    const client = await open()
    await addFile(client, 'content')
    await addFile(client, 'x'.repeat(3000), 'long.txt')
    if (password) await client.enableVaultEncryption(password)
    const { name } = await client.exportVault()
    assert.match(name, /^twice-default-\d{4}-\d\d-\d\d\.twice$/)
    const file = exported.file!
    await resetDesktop()

    const other = await open()
    await addFile(other, 'to be replaced', 'mine.txt')
    const vault = await other.readVaultFile(file)
    assert.equal(vault.attachments?.size, 2)
    await other.importVault(vault, password)
    assert.equal(await other.bringFilesBack(), 0)
    assert.deepEqual(await readAll(other), { 'a.txt': 'content', 'long.txt': 'x'.repeat(3000) })
    // The file of the vault that went is known, so that it can be deleted.
    await other.tidyFiles()
    assert.equal(other.countRows('files WHERE deleted_on IS NOT NULL'), 1)
  })
}

test('an export cut short is refused, and the open vault stays', async () => {
  const client = await open()
  await addFile(client, 'x'.repeat(3000))
  await client.exportVault()
  const cut = exported.file!.slice(0, exported.file!.size - 3000)
  await assert.rejects(client.readVaultFile(cut), /cut short/)

  // The size is checked before anything is read in memory.
  const size = Buffer.from((300 * 1024 * 1024).toString(8).padStart(11, '0'))
  const huge = new Blob([exported.file!.slice(0, 124), size, exported.file!.slice(135)])
  await assert.rejects(client.readVaultFile(huge), /over 256 MB/)
  const plain = Object.defineProperty(new Blob(['x']), 'size', { value: 300 * 1024 * 1024 })
  await assert.rejects(client.readVaultFile(plain), /over 256 MB/)
  assert.deepEqual(await readAll(client), { 'a.txt': 'x'.repeat(3000) })
})

test('a vault is not replaced when the files that come with it cannot be written', async () => {
  const client = await open()
  await addFile(client, 'content')
  await client.exportVault()
  const vault = await client.readVaultFile(exported.file!)
  client.deleteDocument('loose', client.listDocuments({ kind: 'loose' })[0].id)
  await addFile(client, 'later', 'later.txt')
  failing.attachment = () => 'disk full'
  await assert.rejects(client.importVault(vault), /disk full/)
  assert.deepEqual(await readAll(client), { 'later.txt': 'later' })
})

test('a document moved elsewhere keeps its file', async () => {
  const client = await open()
  const doc = await addFile(client, 'content')
  const project = client.insertRow('projects', {
    name: 'P', project_type: 'software_dev', created_at: '2026',
  })
  client.moveDocument('loose', doc.id, { kind: 'project', id: project })
  const [moved] = client.listDocuments({ kind: 'project', id: project })
  assert.equal(moved.file_id, doc.file_id)
  assert.equal(text(await client.readFile(moved.file_id)), 'content')
})
