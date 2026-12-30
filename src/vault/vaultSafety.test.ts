/**
 * The vault file must survive a failed read and a failed write must be
 * reported.
 */
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { backups, disk, failing, launch, resetDesktop, storage } from '../test/fakeDesktop.ts'

type Client = typeof import('../test/client.ts')

function addAccount(client: Client, name: string): void {
  client
    .getDatabase()
    .run(`INSERT INTO accounts (id, name, created_at) VALUES (:id, :name, '2026-01-01')`, {
      ':id': name,
      ':name': name,
    })
  client.persistDatabase()
}

function hasAccount(client: Client, name: string): boolean {
  const rows = client
    .getDatabase()
    .exec(`SELECT 1 FROM accounts WHERE name = '${name}'`)
  return rows.length > 0
}

/** A saved vault holding `mine`; returns the file content. */
async function savedVault(): Promise<string> {
  const client = await launch()
  await client.openDatabase()
  addAccount(client, 'mine')
  await client.flushPersist()
  return disk.get('default')!
}

beforeEach(resetDesktop)

test('the first launch saves nothing until the user starts', async () => {
  const client = await launch()
  assert.equal((await client.openDatabase()).firstLaunch, true)
  await client.flushPersist()
  assert.equal(disk.size, 0)
  // Closed on the welcome page: the next launch shows it again.
  const again = await launch()
  assert.equal((await again.openDatabase()).firstLaunch, true)
})

for (const sample of [true, false]) {
  test(`the first vault is saved ${sample ? 'with sample data' : 'empty'}`, async () => {
    const client = await launch()
    await client.openDatabase()
    client.startFirstVault(sample)
    client.startFirstVault(true) // A second click changes nothing.
    await client.flushPersist()
    const again = await launch()
    assert.equal((await again.openDatabase()).firstLaunch, false)
    assert.equal(hasAccount(again, 'NORDCOOP'), sample)
  })
}

test('a vault imported on the first launch replaces the welcome page', async () => {
  await savedVault()
  const exported = await launch()
  await exported.openDatabase()
  const dump = exported.exportDatabaseBase64()
  await exported.flushPersist()
  disk.clear()
  storage.clear()
  const client = await launch()
  assert.equal((await client.openDatabase()).firstLaunch, true)
  await client.importVault({ text: dump })
  await client.flushPersist()
  const again = await launch()
  assert.equal((await again.openDatabase()).firstLaunch, false)
  assert.ok(hasAccount(again, 'mine'))
})

test('a saved vault opens again with its data', async () => {
  await savedVault()
  const client = await launch()
  const result = await client.openDatabase()
  assert.equal(result.firstLaunch, false)
  assert.ok(hasAccount(client, 'mine'))
})

test('a vault file that cannot be read is never replaced', async () => {
  const good = await savedVault()
  failing.read = 'read db dump: file in use'
  const client = await launch()
  await assert.rejects(client.openDatabase(), /file in use/)
  client.persistDatabase()
  await client.flushPersist()
  assert.equal(disk.get('default'), good)

  failing.read = null
  const again = await launch()
  await again.openDatabase()
  assert.ok(hasAccount(again, 'mine'))
})

const DAMAGED: Record<string, (dump: string) => string> = {
  'cut in half': (dump) => dump.slice(0, Math.floor(dump.length / 8) * 4),
  'not a database': (dump) => 'A'.repeat(dump.length),
  'not base64': () => '\0\0\0\0',
  empty: () => ' ',
}
for (const [label, damage] of Object.entries(DAMAGED)) {
  test(`a damaged vault file stops the launch and stays as it is (${label})`, async () => {
    const damaged = damage(await savedVault())
    disk.set('default', damaged)
    const client = await launch()
    await assert.rejects(client.openDatabase(), { name: 'VaultUnreadableError' })
    client.persistDatabase()
    await client.flushPersist()
    assert.equal(disk.get('default'), damaged)
  })

  test(`importing a damaged file keeps the open vault (${label})`, async () => {
    const damaged = damage(await savedVault())
    const client = await launch()
    await client.openDatabase()
    await client.flushPersist()
    const good = disk.get('default')
    await assert.rejects(client.importVault({ text: damaged }))
    await client.flushPersist()
    assert.equal(disk.get('default'), good)
    assert.ok(hasAccount(client, 'mine'))
  })
}

test('a failed save is reported until a save succeeds', async () => {
  const good = await savedVault()
  const client = await launch()
  await client.openDatabase()
  await client.flushPersist()
  const seen: Array<string | null> = []
  client.subscribePersistError(() => seen.push(client.getPersistError()))

  failing.write = 'write db dump temp: disk full'
  addAccount(client, 'unsaved')
  await client.flushPersist()
  assert.equal(client.getPersistError(), failing.write)
  assert.equal(disk.get('default')!.length, good.length)

  failing.write = null
  client.persistDatabase()
  await client.flushPersist()
  assert.deepEqual(seen, ['write db dump temp: disk full', null])
  const again = await launch()
  await again.openDatabase()
  assert.ok(hasAccount(again, 'unsaved'))
})

test('unsaved changes keep the vault open instead of switching', async () => {
  await savedVault()
  const client = await launch()
  await client.openDatabase()
  failing.write = 'disk full'
  addAccount(client, 'unsaved')
  await assert.rejects(client.openDatabase('other'), /disk full/)
  assert.ok(hasAccount(client, 'unsaved'))
})

test('switching to an unreadable vault keeps the current one open', async () => {
  await savedVault()
  disk.set('other', 'AAAA')
  const client = await launch()
  await client.openDatabase()
  await assert.rejects(client.openDatabase('other'), {
    name: 'VaultUnreadableError',
  })
  addAccount(client, 'after')
  await client.flushPersist()
  assert.equal(client.getPersistError(), null)
  assert.equal(disk.get('other'), 'AAAA')
  const again = await launch()
  await again.openDatabase()
  assert.ok(hasAccount(again, 'after'))
})

test('a new password opens the vault and the old one does not', async () => {
  await savedVault()
  const client = await launch()
  await client.openDatabase()
  await client.enableVaultEncryption('old')
  await assert.rejects(client.changeVaultPassword('wrong', 'new'), /Wrong password/)
  await client.changeVaultPassword('old', 'new')

  const again = await launch()
  await again.openDatabase()
  await assert.rejects(again.unlockVaultWithPassword('old'), /Wrong password/)
  await again.unlockVaultWithPassword('new')
  assert.ok(hasAccount(again, 'mine'))
})

test('a password change that cannot be saved keeps the old one', async () => {
  await savedVault()
  const client = await launch()
  await client.openDatabase()
  await client.enableVaultEncryption('old')
  failing.write = 'disk full'
  await assert.rejects(client.changeVaultPassword('old', 'new'), /disk full/)
  failing.write = null

  const again = await launch()
  await again.openDatabase()
  await again.unlockVaultWithPassword('old')
  assert.ok(hasAccount(again, 'mine'))
})

test('an encrypted vault still locks, unlocks and saves', async () => {
  await savedVault()
  const client = await launch()
  await client.openDatabase()
  await client.enableVaultEncryption('secret')
  assert.match(disk.get('default')!, /^\{/)

  const again = await launch()
  assert.equal((await again.openDatabase()).locked, true)
  await again.unlockVaultWithPassword('secret')
  assert.ok(hasAccount(again, 'mine'))
})

test('turning encryption off leaves a readable vault with its data', async () => {
  await savedVault()
  const client = await launch()
  await client.openDatabase()
  await client.enableVaultEncryption('secret')
  await assert.rejects(client.disableVaultEncryption('wrong'), /Wrong password/)
  assert.match(disk.get('default')!, /^\{/)
  await client.disableVaultEncryption('secret')
  const again = await launch()
  assert.ok(!(await again.openDatabase()).locked)
  assert.ok(hasAccount(again, 'mine'))
})

test('each vault keeps its own data', async () => {
  await savedVault()
  const { createVault } = await import('./registry.ts')
  const client = await launch()
  await client.openDatabase()
  const other = createVault('Other').id
  await client.openDatabase(other)
  assert.ok(!hasAccount(client, 'mine'))
  addAccount(client, 'theirs')
  await client.openDatabase('default')
  assert.ok(hasAccount(client, 'mine'))
  assert.ok(!hasAccount(client, 'theirs'))
  await client.openDatabase(other)
  assert.ok(hasAccount(client, 'theirs'))
})

test('a vault id is never the folder above', async () => {
  const { vaultFolderName } = await import('./registry.ts')
  assert.equal(vaultFolderName('..'), '__')
  assert.equal(vaultFolderName('../a'), '.._a')
  assert.equal(vaultFolderName('3f2a-9c.1'), '3f2a-9c.1')
})

test('before an update the vault is set aside as it was, once', async () => {
  const old = await savedVault()
  const client = await launch()
  await client.openDatabase()
  client.keepOldVault('default', old)
  failing.backup = 'disk full'
  addAccount(client, 'later')
  await client.flushPersist()
  // Without the copy the vault is not written.
  assert.equal(client.getPersistError(), 'disk full')
  assert.equal(disk.get('default'), old)

  failing.backup = null
  assert.equal(await client.saveVault(), null)
  assert.equal(await client.saveVault(), null)
  assert.deepEqual([...backups.values()], [old])
  assert.match([...backups.keys()][0], /^before-update-\d{4}-\d\d-\d\d-\d{6}\.b64$/)
  const again = await launch()
  await again.openDatabase()
  assert.ok(hasAccount(again, 'later'))
})

test('only the copy from before the last update stays, and the dated backups are not touched', async () => {
  const old = await savedVault()
  backups.set('before-update-2026-01-01-090000.b64', 'two updates ago')
  backups.set('before-update-2026-01-02-090000.twiceenc.json', 'the update before')
  backups.set('twice.vault.default.sqlite.v5-2026-01-01-090000.b64', 'a dated backup')
  const client = await launch()
  await client.openDatabase()
  client.keepOldVault('default', old)

  // Until the new copy is written, the others stay.
  failing.backup = 'disk full'
  assert.equal(await client.saveVault(), 'disk full')
  assert.equal(backups.size, 3)

  failing.backup = null
  assert.equal(await client.saveVault(), null)
  assert.deepEqual([...backups.values()].sort(), ['a dated backup', old].sort())
})

test('many changes share one save, a moment later', async () => {
  const good = await savedVault()
  const client = await launch()
  await client.openDatabase()
  await client.flushPersist()
  let saves = 0
  client.subscribeVaultSaved(() => (saves += 1))
  for (const name of ['a', 'b', 'c']) addAccount(client, name)
  assert.equal(saves, 0)
  await new Promise((resolve) => setTimeout(resolve, 900))
  assert.equal(saves, 1)
  assert.notEqual(disk.get('default'), good)
})

test('an encrypted vault is never saved in clear, even if the storage is emptied', async () => {
  await savedVault()
  const client = await launch()
  await client.openDatabase()
  await client.enableVaultEncryption('secret')
  storage.clear()
  addAccount(client, 'later')
  await client.flushPersist()
  assert.match(disk.get('default')!, /^\{/)

  const again = await launch()
  assert.equal((await again.openDatabase()).locked, true)
  await again.unlockVaultWithPassword('secret')
  assert.ok(hasAccount(again, 'later'))
})

test('the app stopped while a password was being set: the vault opens, without one', async () => {
  const plain = await savedVault()
  const client = await launch()
  await client.openDatabase()
  await client.enableVaultEncryption('secret')
  disk.set('default', plain)

  const again = await launch()
  assert.equal((await again.openDatabase()).locked, false)
  assert.ok(!again.isVaultEncrypted())
  addAccount(again, 'later')
  await again.flushPersist()
  assert.equal(again.getPersistError(), null)
})

test('encryption that cannot be saved stays off', async () => {
  await savedVault()
  const client = await launch()
  await client.openDatabase()
  failing.write = 'disk full'
  await assert.rejects(client.enableVaultEncryption('secret'), /disk full/)
  assert.ok(!client.isVaultEncrypted())
})

test('unlocking a vault whose key was made in another way makes the current one', async () => {
  await savedVault()
  const client = await launch()
  await client.openDatabase()
  const crypto = await import('./crypto.ts')
  await client.flushPersist()
  const before = { kdf: 'pbkdf2-sha256', iterations: 600_000 } as const
  const weak = await crypto.createCryptoFromPassword('secret', before)
  disk.set('default', await crypto.encryptPlainDump(client.exportDatabaseBase64(), weak))

  const kdf = () => JSON.parse(disk.get('default')!).kdf
  for (const write of ['disk full', null]) {
    const again = await launch()
    await again.openDatabase()
    failing.write = write
    await again.unlockVaultWithPassword('secret')
    assert.ok(hasAccount(again, 'mine'))
    assert.equal(kdf(), write ? 'pbkdf2-sha256' : 'argon2id')
    failing.write = null
    await again.flushPersist()
  }
  const last = await launch()
  assert.equal((await last.openDatabase()).locked, true)
  await last.unlockVaultWithPassword('secret')
})

test('a file cannot ask for endless work to check its password', async () => {
  const crypto = await import('./crypto.ts')
  const file = JSON.parse(await crypto.encryptPlainDump('', await crypto.createCryptoFromPassword('secret')))
  const parse = (change: object) => crypto.parseEncryptedVaultBlob(JSON.stringify({ ...file, ...change }))
  parse({})
  for (const change of [
    { iterations: 1e12 },
    { memoryKiB: 1e9 },
    { memoryKiB: undefined },
    { kdf: 'pbkdf2-sha256', iterations: 1e12 },
    { kdf: 'other' },
  ]) {
    assert.throws(() => parse(change), JSON.stringify(change))
  }
})

test('opening a vault changes no account and no project', async () => {
  await savedVault()
  const client = await launch()
  await client.openDatabase()
  const db = client.getDatabase()
  db.run(`UPDATE accounts SET color = '#3d6ea8'`)
  db.run(`INSERT INTO accounts (id, name, color, created_at) VALUES ('b', 'Imported', '#3d6ea8', '2026-01-01')`)
  db.run(`INSERT INTO projects (id, account_id, name, created_at) VALUES ('prj-iso', 'b', 'Progress', '2026-01-01')`)
  client.persistDatabase()
  const state = (c: Client) =>
    c.getDatabase().exec('SELECT * FROM accounts; SELECT * FROM projects')
  const before = state(client)
  const again = await launch()
  await again.openDatabase()
  assert.deepEqual(state(again), before)
})
