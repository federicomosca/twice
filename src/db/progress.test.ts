/** Progress: a new day goes on from the last one, and what is changed today stays. */
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { resetDesktop } from '../test/fakeDesktop.ts'

const client = await import('../test/client.ts')
const q = await import('../test/queries.ts')
const { createVault } = await import('../vault/registry.ts')

beforeEach(async () => {
  await client.flushPersist()
  resetDesktop()
  await client.openDatabase(createVault('Test').id)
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

/* ---------- Only the days when something changed ---------- */

/** Open the Progress of today, change it, then make it one of an earlier day. */
function dayWith(day: string, change?: (tile: string) => void): string {
  const { id } = q.startTodayProgress()
  const [tile] = q.syncProgressEntries(id)
  change?.(tile.id)
  q.updateRow('progress_reports', id, { day, title: `${day} Progress` })
  return id
}

const history = () => q.listProgressReports().map((report) => report.day)
const saved = () => q.countRows('progress_reports')

test('days without changes are not in the history, and go when a new day starts', () => {
  past('2020-01-01', 'waiting')
  // As older versions left them: several equal days in a row.
  for (const day of ['2020-01-02', '2020-01-03']) {
    const id = q.insertRow('progress_reports', { day, title: `${day} SAL`, created_at: '', updated_at: '' })
    const [tile] = q.syncProgressEntries(id)
    q.updateProgressEntry(tile.id, { notes: 'waiting', phase: 'uat' })
  }
  assert.deepEqual(history(), ['2020-01-01'])
  assert.equal(saved(), 3)

  const { tiles } = today()
  assert.equal(saved(), 2)
  assert.deepEqual([tiles[0].notes, tiles[0].phase], ['waiting', 'uat'])
  assert.deepEqual(history(), ['2020-01-01'])

  q.updateProgressEntry(tiles[0].id, { notes: 'arrived' })
  assert.equal(history().length, 2)
  q.updateProgressEntry(tiles[0].id, { notes: 'waiting' })
  assert.equal(history().length, 1)
})

test('a note or a phase that changes, or is taken away, keeps the day', () => {
  past('2020-01-01', 'waiting')
  dayWith('2020-01-02', (tile) => q.updateProgressEntry(tile, { phase: 'in_production' }))
  dayWith('2020-01-03', (tile) => q.updateProgressEntry(tile, { notes: 'arrived' }))
  dayWith('2020-01-04', (tile) => q.updateProgressEntry(tile, { notes: '', phase: null }))
  today()
  assert.deepEqual(history(), ['2020-01-04', '2020-01-03', '2020-01-02', '2020-01-01'])
})

test('HOT, a new project and an archived one are not changes', () => {
  const project = past('2020-01-01', 'waiting')
  q.createProject({ name: 'New' })
  dayWith('2020-01-02')
  q.setProjectHot(project.id, true)
  dayWith('2020-01-03')
  q.updateProject(project.id, { archived: true })
  dayWith('2020-01-04')
  today()
  assert.deepEqual(history(), ['2020-01-01'])
  assert.equal(saved(), 2)
})

test('a day that a text links to stays, and so does one with a text of its own', () => {
  past('2020-01-01', 'waiting')
  const linked = dayWith('2020-01-02')
  q.createNote('N', `see [that day](twice://progress-report/${linked})`)
  // Old versions copied the text to the next day: the copy is not its own.
  const own = dayWith('2020-01-03')
  q.updateRow('progress_reports', own, { body: 'old text' })
  const copy = dayWith('2020-01-04')
  q.updateRow('progress_reports', copy, { body: 'old text' })
  const named = dayWith('2020-01-05')
  q.updateRow('progress_reports', named, { title: 'Kick-off' })
  today()
  assert.deepEqual(history(), ['2020-01-05', '2020-01-03', '2020-01-02', '2020-01-01'])
})
