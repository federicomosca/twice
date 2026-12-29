import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Item } from '../db/types.ts'
import {
  topicItemsToGo,
  topicStatus,
  topicStatusIconClass,
  topicStatusRowClass,
} from './itemStatus.ts'

const items = (...statuses: Item['status'][]) =>
  statuses.map((status) => ({ status, to_release: false, stage: null }))
const toRelease = (stage: Item['stage']) => ({ status: 'done' as const, to_release: true, stage })

test('the colour of a Topic: to do, then in progress, then suspended, then done', () => {
  assert.equal(topicStatus(items('in_progress', 'todo')), 'todo')
  assert.equal(topicStatus(items('done', 'in_progress')), 'in_progress')
  assert.equal(topicStatus(items('done', 'suspended')), 'suspended')
  assert.equal(topicStatus(items('done')), 'done')
})

test('a Topic all done is white until everything is in production', () => {
  assert.equal(topicStatus([...items('done'), toRelease('testing')]), 'done_pending')
  assert.equal(topicStatus([toRelease('testing'), toRelease('production')]), 'done_pending')
  assert.equal(topicStatus([...items('done'), toRelease('production')]), 'done')
  assert.equal(topicStatus([...items('todo'), toRelease('testing')]), 'todo')
})

test('a Topic counts what still keeps it open', () => {
  assert.equal(topicItemsToGo([]), 0)
  assert.equal(topicItemsToGo([...items('done'), toRelease('production')]), 0)
  assert.equal(topicItemsToGo([...items('todo'), toRelease('production')]), 1)
  assert.equal(topicItemsToGo([...items('suspended'), toRelease('testing')]), 2)
})

test('a Topic with no items is grey like a closed one', () => {
  assert.equal(topicStatusRowClass([]), 'topic-status-empty')
  assert.equal(topicStatusIconClass([]), 'kind-icon item-icon done')
})
