/** Progress: a new day goes on from the last one, and what is changed today stays. */
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { resetDesktop } from '../test/fakeDesktop.ts'

const client = await import('./client.ts')
const q = await import('../test/queries.ts')
const { createVault } = await import('../lib/vaults.ts')

beforeEach(async () => {
  await client.flushPersist()
  resetDesktop()
  await client.switchDatabaseVault(createVault('Test').id, { welcomeIfEmpty: false })
})

/** A Progress of an earlier day, with one tile. */
function past(day: string, notes: string) {
  const project = q.createProject({ name: 'P' })
  const { id } = q.startTodayProgress()
  const [tile] = q.syncProgressEntries(id)
  q.updateProgressEntry(tile.id, { notes, phase: notes ? 'uat' : null })
  q.updateRow('progress_reports', id, { day })
  return project
}

const today = () => {
  const started = q.startTodayProgress()
  return { ...started, tiles: q.syncProgressEntries(started.id) }
}

test('a new day starts from the last tiles with something in them', () => {
  const project = past('2020-01-01', 'waiting for them')
  q.insertRow('progress_reports', { day: '2020-01-02', title: '', created_at: '', updated_at: '' })
  q.createProject({ name: 'New' })

  const { created, copied, tiles } = today()
  assert.deepEqual([created, copied], [true, true])
  assert.deepEqual(
    tiles.map(({ project_id, phase, notes }) => [project_id === project.id, phase, notes]),
    [
      [true, 'uat', 'waiting for them'],
      [false, null, ''],
    ],
  )
})

test('opening it again does not bring back what was removed today', () => {
  past('2020-01-01', 'waiting for them')
  const [tile] = today().tiles
  q.updateProgressEntry(tile.id, { notes: '' })
  q.updateProgressEntry(tile.id, { phase: 'developments' })

  const again = today()
  assert.deepEqual([again.created, again.copied], [false, false])
  assert.deepEqual([again.tiles[0].phase, again.tiles[0].notes], ['developments', ''])
})
