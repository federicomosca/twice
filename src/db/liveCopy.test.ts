/**
 * The live copy must follow every save, never hide a failure, and be enough to
 * restore the vault. The Tauri side is replaced by in-memory files.
 */
import assert from 'node:assert/strict'
import { afterEach, beforeEach, mock, test } from 'node:test'

type Args = Record<string, string>

const disk = new Map<string, string>()
/** Files in the chosen folder. */
const drive = new Map<string, string>()
/** What the desktop side would copy on quit. */
const queued = new Set<string>()
/** Vault of each copy attempt. */
let attempts: string[] = []
let copyError: string | null = null
/** Pretend size of the vault file. */
let reportedBytes = 0

async function invoke(cmd: string, args: Args = {}) {
  const id = args.workspaceId!
  if (cmd === 'load_db_dump') return disk.get(id) ?? null
  if (cmd === 'save_db_dump') disk.set(id, args.data!)
  if (cmd === 'delete_db_dump') disk.delete(id)
  if (cmd === 'queue_live_copy') queued.add(id)
  if (cmd === 'cancel_live_copy') queued.delete(id)
  if (cmd === 'save_live_copy') {
    attempts.push(id)
    if (copyError) throw copyError
    queued.delete(id)
    const path = `${args.folder}/${args.stem}`
    drive.set(path, disk.get(id)!)
    return { path, bytes: reportedBytes }
  }
  return null
}

const storage = new Map<string, string>()
const g = globalThis as Record<string, unknown>
g.localStorage = {
  getItem: (k: string) => storage.get(k) ?? null,
  setItem: (k: string, v: string) => void storage.set(k, String(v)),
  removeItem: (k: string) => void storage.delete(k),
}
g.window = { __TAURI_INTERNALS__: { invoke } }
console.error = () => {}

const client = await import('./client.ts')
const live = await import('./liveCopy.ts')
const { saveAutoBackupPref } = await import('../lib/autoBackupPref.ts')
const { loadLiveCopyPref, saveLiveCopyPref } = await import(
  '../lib/liveCopyPref.ts'
)
const {
  createWorkspace,
  deleteWorkspace,
  getActiveWorkspaceId,
  setActiveWorkspaceId,
} = await import('../lib/workspaces.ts')

/** Let queued promises (saves, copies) run; timers are mocked. */
async function settle(): Promise<void> {
  await client.flushPersist()
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r))
}

async function wait(ms: number): Promise<void> {
  mock.timers.tick(ms)
  await settle()
}

async function addAccount(name: string): Promise<void> {
  client
    .getDatabase()
    .run(`INSERT INTO accounts (id, name, created_at) VALUES (:n, :n, '2026-01-01')`, {
      ':n': name,
    })
  client.persistDatabase()
  await settle()
}

function hasAccount(name: string): boolean {
  return (
    client.getDatabase().exec(`SELECT 1 FROM accounts WHERE name = '${name}'`)
      .length > 0
  )
}

async function turnOn(): Promise<void> {
  saveAutoBackupPref({ folder: '/drive' })
  saveLiveCopyPref({ enabled: true })
  await live.applyLiveCopySettings()
  attempts = []
}

const copyPath = () => loadLiveCopyPref().lastPath!

/** Copies of one vault; the vaults of earlier tests can still have one due. */
const copiesOf = (id = getActiveWorkspaceId()) =>
  attempts.filter((a) => a === id).length

/** Tests share one client: each one works in a new vault. */
let vaultCount = 0
beforeEach(async () => {
  copyError = null
  reportedBytes = 0
  mock.timers.enable({ apis: ['setTimeout'] })
  vaultCount += 1
  const { id } = createWorkspace(`Lavoro ${vaultCount}`)
  await client.switchDatabaseWorkspace(id)
  await settle()
  attempts = []
})
afterEach(async () => {
  await client.flushPersist() // Its timer belongs to the clock reset here.
  mock.timers.reset()
})

test('nothing is copied while the live copy is off', async () => {
  await addAccount('a')
  await wait(10 * 60_000)
  assert.equal(copiesOf(), 0)
  assert.equal(live.getLiveCopyStatus().enabled, false)
})

test('a change is copied 30 seconds later, once for a burst of changes', async () => {
  await turnOn()
  await addAccount('first')
  await wait(20_000)
  await addAccount('second')
  assert.equal(copiesOf(), 0)
  assert.equal(live.getLiveCopyStatus().waiting, true)
  assert.equal(queued.has(getActiveWorkspaceId()), true)
  await wait(10_000)
  assert.equal(copiesOf(), 1)
  assert.equal(queued.has(getActiveWorkspaceId()), false)
  assert.equal(live.getLiveCopyStatus().waiting, false)
  assert.ok(live.getLiveCopyStatus().lastCopyAt)
  const saved = disk.get(getActiveWorkspaceId())
  assert.equal(drive.get(copyPath()), saved)
})

test('a large vault is copied less often', async () => {
  reportedBytes = 10 * 1024 * 1024
  await turnOn()
  await addAccount('a')
  await wait(60_000)
  assert.equal(copiesOf(), 0)
  await wait(60_000)
  assert.equal(copiesOf(), 1)
})

test('a failed copy is reported and retried until it works', async () => {
  await turnOn()
  const before = live.getLiveCopyStatus().lastCopyAt
  copyError = 'folder not found: /drive'
  await addAccount('a')
  await wait(30_000)
  assert.equal(live.getLiveCopyStatus().lastError, copyError)
  assert.equal(live.getLiveCopyStatus().lastCopyAt, before)
  assert.equal(client.getPersistError(), null)
  copyError = null
  await wait(live.RETRY_MS)
  assert.equal(live.getLiveCopyStatus().lastError, null)
  assert.equal(drive.get(copyPath()), disk.get(getActiveWorkspaceId()))
})

test('switching vault still copies the changes of the previous one', async () => {
  await turnOn()
  const first = getActiveWorkspaceId()
  const path = copyPath()
  await addAccount('a')
  const other = createWorkspace('Altro')
  await client.switchDatabaseWorkspace(other.id)
  await wait(30_000)
  assert.equal(drive.get(path), disk.get(first))
  assert.equal(live.getLiveCopyStatus().enabled, false)
})

test('a deleted vault keeps its last copy and is not copied again', async () => {
  await turnOn()
  const first = getActiveWorkspaceId()
  const path = copyPath()
  await addAccount('a')
  const other = createWorkspace('Altro')
  await client.switchDatabaseWorkspace(other.id)
  setActiveWorkspaceId(other.id)
  deleteWorkspace(first)
  await client.wipeWorkspaceVault(first)
  await wait(5 * 60_000)
  assert.equal(copiesOf(first), 0)
  assert.ok(drive.get(path))
})

test('turning it off stops the copies', async () => {
  await turnOn()
  await addAccount('a')
  saveLiveCopyPref({ enabled: false })
  await live.applyLiveCopySettings()
  await wait(10 * 60_000)
  assert.equal(copiesOf(), 0)
  assert.equal(queued.has(getActiveWorkspaceId()), false)
})

test('importing the live copy brings the data back', async () => {
  await turnOn()
  await addAccount('to restore')
  await wait(30_000)
  const copy = drive.get(copyPath())!
  await client.switchDatabaseWorkspace(createWorkspace('Nuovo PC').id)
  assert.equal(hasAccount('to restore'), false)
  await client.loadDatabaseFromImportText(copy)
  assert.ok(hasAccount('to restore'))
})

test('the copy of an encrypted vault is encrypted and restores with the password', async () => {
  await turnOn()
  await addAccount('secret account')
  await client.enableVaultEncryption('pw')
  await wait(30_000)
  const copy = drive.get(copyPath())!
  assert.match(copy, /^\{/)
  await client.switchDatabaseWorkspace(createWorkspace('Nuovo PC').id)
  await assert.rejects(client.loadDatabaseFromImportText(copy), /Password/)
  await client.loadDatabaseFromImportText(copy, 'pw')
  assert.ok(hasAccount('secret account'))
})

test('the file name never matches the dated backups or another installation', async () => {
  await turnOn()
  const { stem } = loadLiveCopyPref()
  const id = getActiveWorkspaceId()
  assert.match(stem, /^twice-live-copy-lavoro-\d+-[0-9a-f]{8}$/)
  assert.equal(stem.startsWith(client.getStorageKey(id)), false)
  storage.delete(`twice.liveCopy.v1.${id}`) // same vault on a new PC
  assert.notEqual(saveLiveCopyPref({ enabled: true }).stem, stem)
})
