/** “Back to” follows where a page was opened from; Back and Forward, the order in which pages were seen. */
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import type { NavSelection } from '../db/types.ts'

const storage = new Map<string, string>()
const g = globalThis as Record<string, unknown>
g.localStorage = {
  getItem: (k: string) => storage.get(k) ?? null,
  setItem: (k: string, v: string) => void storage.set(k, String(v)),
  removeItem: (k: string) => void storage.delete(k),
}
g.window = { dispatchEvent: () => true }

const client = await import('../test/client.ts')
const q = await import('../test/queries.ts')
const nav = await import('./navHistory.ts')
const { createVault } = await import('../vault/registry.ts')

const home: NavSelection = { kind: 'home' }
const calendar: NavSelection = { kind: 'calendar' }
const pipeline: NavSelection = { kind: 'pipeline' }
let project: NavSelection, topic: NavSelection, item: NavSelection & { id: string }

beforeEach(async () => {
  storage.clear()
  await client.openDatabase(createVault('Test').id)
  const { id } = q.createProject({ name: 'CRM' })
  const { id: topicId } = q.createTopic(id, 'Mapping')
  project = { kind: 'project', id }
  topic = { kind: 'topic', id: topicId }
  item = { kind: 'item', id: q.createItem({ project_id: id, topic_id: topicId, title: 'Fields' }).id }
})

const backTo = (history: ReturnType<typeof nav.startAt>) => nav.origin(history)?.page ?? null

test('back to the page it was opened from, and from the sidebar to none', () => {
  let history = nav.openAlone(nav.openAlone(nav.startAt(home), pipeline), calendar)
  assert.equal(backTo(history), null)
  history = nav.openFrom(history, item)
  assert.deepEqual(backTo(history), calendar)
  assert.equal(backTo(nav.openAlone(history, topic)), null)
  assert.deepEqual(nav.goBack(nav.openAlone(history, topic), project).now.page, project)
})

test('a page already on the way is a return, not one more step', () => {
  let history = nav.openFrom(nav.openAlone(nav.startAt(home), calendar), item)
  history = nav.openFrom(history, topic)
  assert.deepEqual(backTo(history), item)
  history = nav.openFrom(history, item)
  assert.deepEqual(backTo(history), calendar)
})

test('what was deleted is skipped, and a page never leads back to itself', () => {
  let history = nav.openFrom(nav.openAlone(nav.startAt(home), calendar), topic)
  history = nav.openFrom(history, item)
  q.deleteItem(item.id)
  history = nav.replacePage(history, topic)
  assert.deepEqual(backTo(history), calendar)

  history = nav.openFrom(history, project)
  q.deleteTopic((topic as { id: string }).id)
  assert.deepEqual(backTo(history), calendar)
  assert.deepEqual(nav.stepBack(history).now.page, calendar)
})

test('Back and Forward go through the pages as they were seen', () => {
  const seen = nav.openAlone(nav.openFrom(nav.startAt(calendar), item), topic)
  const back = nav.stepBack(seen)
  assert.deepEqual(back.now.page, item)
  assert.deepEqual(backTo(back), calendar)
  assert.deepEqual(nav.stepForward(back).now, seen.now)
  assert.deepEqual(nav.stepForward(seen), seen)
})
