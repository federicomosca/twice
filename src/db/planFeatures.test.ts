/** Go to timer, Resume proposal and copying settings between vaults. */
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
const time = await import('./timeAndActivity.ts')
const { createWorkspace } = await import('../lib/workspaces.ts')
const { timerTarget } = await import('../lib/timerTarget.ts')
const session = await import('../lib/timerSession.ts')
const draft = await import('../lib/draftTimer.ts')
const { resumeOfferFor, dropResumeOffer } = await import('../lib/resumeOffer.ts')
const { readVaultSettings } = await import('./vaultSettings.ts')
const { loadAutoLockPref, saveAutoLockPref } = await import('../lib/autoLockPref.ts')
const { clearSessionKey } = await import('../lib/vaultCrypto.ts')

async function newVault(name: string): Promise<string> {
  const meta = createWorkspace(name)
  await client.switchDatabaseWorkspace(meta.id, { welcomeIfEmpty: false })
  return meta.id
}

function item(title: string, status: 'in_progress' | 'todo' = 'in_progress') {
  const project = q.createProject({ account_id: null, name: title })
  return q.createItem({ project_id: project.id, title, status })
}

const record = (id: string, day: string) =>
  time.createTimeEntry(
    { kind: 'item', id },
    { started_at: `${day}T09:00:00.000Z`, ended_at: `${day}T10:00:00.000Z` },
  )

beforeEach(async () => {
  storage.clear()
  await newVault('Test')
})

test('go to timer: running, then free timer, then paused', () => {
  const a = item('A')
  const b = item('B')
  assert.equal(timerTarget(), null)

  session.markSessionPaused({ kind: 'item', id: a.id }, 1000)
  assert.deepEqual(timerTarget(), { kind: 'item', id: a.id })

  draft.startDraft()
  assert.equal(timerTarget(), 'free-without-item')
  draft.setDraftItem(b.id)
  assert.deepEqual(timerTarget(), { kind: 'item', id: b.id })

  const entry = time.startTimer({ kind: 'item', id: a.id })
  assert.deepEqual(timerTarget(), { kind: 'item', id: a.id })

  time.stopTimer(entry.id)
  draft.clearDraft()
  session.clearTimerSession()
  assert.equal(timerTarget(), null)
})

test('go to timer: a deleted Item leads nowhere', () => {
  session.markSessionPaused({ kind: 'item', id: 'gone' }, 1000)
  assert.equal(timerTarget(), null)
})

test('resume proposes the In progress Item worked on last', () => {
  const older = item('Older')
  const newer = item('Newer')
  const todo = item('Not started', 'todo')
  item('No time')
  assert.equal(time.lastWorkedItemId(), null)
  record(newer.id, '2026-03-02')
  record(older.id, '2026-03-01')
  record(todo.id, '2026-03-03')
  assert.equal(time.lastWorkedItemId(), newer.id)
})

test('the proposal is chosen once and stays dismissed', () => {
  assert.equal(resumeOfferFor('v', () => 'first'), 'first')
  assert.equal(resumeOfferFor('v', () => 'second'), 'first')
  dropResumeOffer('v')
  assert.equal(resumeOfferFor('v', () => 'third'), null)
})

test('the auto lock is one for the app, the strictest of the old per-vault ones', async () => {
  const first = await newVault('Lenient')
  const second = await newVault('Strict')
  storage.delete('twice.autoLock.v2')
  storage.set(`twice.autoLock.v1.${first}`, '{"onWindowsLock":true,"idleMinutes":0}')
  storage.set(`twice.autoLock.v1.${second}`, '{"onWindowsLock":false,"idleMinutes":15}')
  assert.deepEqual(loadAutoLockPref(), { onWindowsLock: true, idleMinutes: 15 })
  saveAutoLockPref({ idleMinutes: 30 })
  assert.deepEqual(loadAutoLockPref(), { onWindowsLock: true, idleMinutes: 30 })
})

test('settings are read from a closed, encrypted vault without changing it', async () => {
  const source = await newVault('Source')
  q.updateWorkspaceSettings({ nav_learn: false })
  q.updateWorkspaceEntityConfig({ tema_due_dates: false, artifact_tags: ['x'] })
  await client.enableVaultEncryption('secret-password')
  await client.flushPersist()
  await newVault('Other')
  const stored = () => storage.get(`twice.vault.${source}.sqlite.v5`)
  const before = stored()

  clearSessionKey(source)
  await assert.rejects(readVaultSettings(source), /Password required/)
  await assert.rejects(readVaultSettings(source, 'wrong'), /Wrong password/)
  const copy = await readVaultSettings(source, 'secret-password')
  // Every page is always on, whatever an older vault stored.
  assert.equal(copy.settings.nav_learn, true)
  const config = JSON.parse(copy.settings.entity_config_json)
  assert.equal(config.tema_due_dates, false)
  assert.deepEqual(config.artifact_tags, [])
  assert.equal(stored(), before)
})

test('switching a section off counts the data it would hide', () => {
  const a = item('A')
  const project = a.project_id
  q.addEntityLink('item', a.id, 'url', 'https://example.com')
  q.addEntityLink('project', project, 'path', 'C:/a')

  assert.equal(q.countProjectSectionData(project, 'project_urls'), 1)
  assert.equal(q.countProjectSectionData(project, 'project_local_paths'), 1)
  assert.equal(q.countProjectSectionData(project, 'project_documents'), 0)
  // A project keeps its own choice, so the vault switch hides nothing there.
  assert.equal(q.countVaultSwitchData('project_urls'), 0)
})
