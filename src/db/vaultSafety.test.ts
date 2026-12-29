/**
 * The vault file must survive a failed read and a failed write must be
 * reported. The Tauri side is replaced by an in-memory disk; `launch()` loads a
 * fresh copy of the DB client, like starting the app again.
 */
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'

type Client = typeof import('./client.ts')

/** Vault files by workspace folder. */
const disk = new Map<string, string>()
/** Set to a message to make the next reads / writes fail like the OS would. */
let readError: string | null = null
let writeError: string | null = null

const storage = new Map<string, string>()
const localStorageMock = {
  get length() {
    return storage.size
  },
  key: (i: number) => [...storage.keys()][i] ?? null,
  getItem: (k: string) => storage.get(k) ?? null,
  setItem: (k: string, v: string) => void storage.set(k, String(v)),
  removeItem: (k: string) => void storage.delete(k),
}

async function invoke(cmd: string, args: Record<string, string> = {}) {
  if (cmd === 'load_db_dump') {
    if (readError) throw readError
    return disk.get(args.workspaceId!) ?? null
  }
  if (cmd === 'save_db_dump') {
    if (writeError) throw writeError
    disk.set(args.workspaceId!, args.data!)
  }
  return null
}

const g = globalThis as Record<string, unknown>
g.localStorage = localStorageMock
g.window = { __TAURI_INTERNALS__: { invoke } }
console.error = () => {}

let launches = 0
async function launch(): Promise<Client> {
  launches += 1
  return (await import(`./client.ts?launch=${launches}`)) as Client
}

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

beforeEach(() => {
  disk.clear()
  storage.clear()
  readError = null
  writeError = null
})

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
  await client.loadDatabaseFromImportText(dump)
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

for (const [label, clearLocalCopy] of [
  ['with an old internal copy', false],
  ['without an internal copy', true],
] as const) {
  test(`a vault file that cannot be read is never replaced (${label})`, async () => {
    const good = await savedVault()
    if (clearLocalCopy) storage.clear()
    readError = 'read db dump: file in use'
    const client = await launch()
    await assert.rejects(client.openDatabase(), /file in use/)
    client.persistDatabase()
    await client.flushPersist()
    assert.equal(disk.get('default'), good)

    readError = null
    const again = await launch()
    await again.openDatabase()
    assert.ok(hasAccount(again, 'mine'))
  })
}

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
    await assert.rejects(client.loadDatabaseFromImportText(damaged))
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

  writeError = 'write db dump temp: disk full'
  addAccount(client, 'unsaved')
  await client.flushPersist()
  assert.equal(client.getPersistError(), writeError)
  assert.equal(disk.get('default')!.length, good.length)

  writeError = null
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
  writeError = 'disk full'
  addAccount(client, 'unsaved')
  await assert.rejects(client.switchDatabaseWorkspace('other'), /disk full/)
  assert.ok(hasAccount(client, 'unsaved'))
})

test('switching to an unreadable vault keeps the current one open', async () => {
  await savedVault()
  disk.set('other', 'AAAA')
  const client = await launch()
  await client.openDatabase()
  await assert.rejects(client.switchDatabaseWorkspace('other'), {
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

  const { clearSessionKey } = await import('../lib/vaultCrypto.ts')
  clearSessionKey('default')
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
  writeError = 'disk full'
  await assert.rejects(client.changeVaultPassword('old', 'new'), /disk full/)
  writeError = null

  const { clearSessionKey } = await import('../lib/vaultCrypto.ts')
  clearSessionKey('default')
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

  const { clearSessionKey } = await import('../lib/vaultCrypto.ts')
  clearSessionKey('default') // session keys live in memory only
  const again = await launch()
  assert.equal((await again.openDatabase()).locked, true)
  await again.unlockVaultWithPassword('secret')
  assert.ok(hasAccount(again, 'mine'))
})

test('a vault id is never the folder above', async () => {
  const { workspaceFolderName } = await import('../lib/workspaces.ts')
  assert.equal(workspaceFolderName('..'), '__')
  assert.equal(workspaceFolderName('../a'), '.._a')
  assert.equal(workspaceFolderName('3f2a-9c.1'), '3f2a-9c.1')
})
