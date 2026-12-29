import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Tree } from '../db/types.ts'
import { dueEntries, entriesBetween } from './calendarMonth.ts'

const record = (id: string, start_date: string | null, due_at: string | null) => ({ id, title: id, start_date, due_at })
const long = record('long', '2026-11-20T09:00:00', '2027-01-10T00:00:00')
const items = [
  long,
  record('started late', '2026-12-28T10:00:00', '2026-12-05T00:00:00'),
  record('no due date', '2026-12-02T10:00:00', null),
  record('evening', null, '2026-12-30T18:00:00'),
  record('morning', null, '2026-12-30T09:00:00'),
]
const topic = { ...record('topic', '2026-12-28T10:00:00', '2026-12-31T00:00:00'), items }
const tree = { accounts: [], unassigned: [{ name: 'Site', topics: [topic], looseItems: [] }] } as unknown as Tree
const ids = (entries: { id: string }[]) => entries.map(({ id }) => id)

test('the Calendar has what is due, the first on top', () => {
  assert.deepEqual(ids(dueEntries(tree, true)), ['started late', 'morning', 'evening', 'topic', 'long'])
  assert.equal(dueEntries(tree, true)[0].start, null)
})

test('the dates of Topics are on it only if the vault shows them', () => {
  assert.ok(!ids(dueEntries(tree, false)).includes('topic'))
})

test('a day or a month lists what is due and what is going on', () => {
  const entries = dueEntries(tree, true)
  assert.deepEqual(ids(entriesBetween(entries, '2026-12-29', '2026-12-29')), ['topic', 'long'])
  assert.deepEqual(ids(entriesBetween(entries, '2026-11-01', '2026-11-31')), ['long'])
  assert.deepEqual(ids(entriesBetween(entries, '2027-02-01', '2027-02-31')), [])
})
