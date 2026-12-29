import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Tree } from '../db/types.ts'
import { datedEntries } from './calendarMonth.ts'

test('the dates of Topics are on the Calendar only if the vault shows them', () => {
  const item = { id: 'item', title: 'Item', start_date: null, due_at: '2026-12-30' }
  const topic = { id: 'topic', title: 'Topic', start_date: '2026-12-28', due_at: '2026-12-31', items: [item] }
  const project = { name: 'Site', topics: [topic], looseItems: [] }
  const tree = { accounts: [], unassigned: [project] } as unknown as Tree
  const ids = (withTopics: boolean) => datedEntries(tree, withTopics).map(({ id }) => id)
  assert.deepEqual(ids(true), ['item', 'topic'])
  assert.deepEqual(ids(false), ['item'])
})
