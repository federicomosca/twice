import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Item, Topic } from '../db/types.ts'
import {
  compareText,
  moveInOrder,
  sortItems,
  sortListedItems,
  sortTopicsInProject,
} from './sort.ts'

const item = (title: string, status: Item['status'], more: Partial<Item> = {}) =>
  ({ title, status, sort_order: null, priority: 2, created_at: '', updated_at: '', ...more }) as Item
const titles = (items: Item[]) => items.map((i) => i.title)

test('a dragged Item takes the place of the one it is dropped on', () => {
  assert.deepEqual(moveInOrder(['a', 'b', 'c'], 'a', 'c'), ['b', 'c', 'a'])
  assert.deepEqual(moveInOrder(['a', 'b', 'c'], 'c', 'a'), ['c', 'a', 'b'])
  assert.deepEqual(moveInOrder(['a', 'b'], 'x', 'a'), ['a', 'b'])
})

test('case and accents do not count between two names', () => {
  assert.deepEqual(['Zeta', 'èrba', 'Erba', 'alfa'].sort(compareText), ['alfa', 'èrba', 'Erba', 'Zeta'])
})

test('Items go by status, then priority, then the last changed; done ones by completion', () => {
  const sorted = sortItems([
    item('done first', 'done', { end_at: '2026-01-01', updated_at: '2026-09-09', priority: 1 }),
    item('done last', 'done', { end_at: '2026-02-01', updated_at: '2026-02-01', priority: 3 }),
    item('suspended', 'suspended'),
    item('old', 'todo', { updated_at: '2026-01-01' }),
    item('new', 'todo', { updated_at: '2026-01-02' }),
    item('urgent', 'todo', { priority: 1 }),
    item('going', 'in_progress', { priority: 3 }),
  ])
  assert.deepEqual(titles(sorted), [
    'going', 'urgent', 'new', 'old', 'suspended', 'done last', 'done first',
  ])
})

test('manual order stays inside each status, never dragged Items last', () => {
  const sorted = sortListedItems(
    [
      item('new', 'todo'),
      item('done', 'done', { sort_order: 0 }),
      item('b', 'todo', { sort_order: 1 }),
      item('a', 'todo', { sort_order: 0 }),
    ],
    { field: 'manual', dir: 'asc' },
  )
  assert.deepEqual(titles(sorted), ['a', 'b', 'new', 'done'])
})

test('descending turns the chosen field, not the names of equal Items', () => {
  const items = [item('b', 'todo'), item('a', 'todo'), item('c', 'todo', { priority: 1 })]
  assert.deepEqual(titles(sortListedItems(items, { field: 'priority', dir: 'asc' })), ['c', 'a', 'b'])
  assert.deepEqual(titles(sortListedItems(items, { field: 'priority', dir: 'desc' })), ['a', 'b', 'c'])
})

test('the Topics of a project go by status, what is closed or empty last', () => {
  const topic = (title: string, items: Item[], priority = 2) =>
    ({ title, items, priority, stage: null, updated_at: '' }) as unknown as Topic & { items: Item[] }
  const sorted = sortTopicsInProject([
    topic('empty', []),
    topic('closed', [item('x', 'done')], 1),
    topic('suspended', [item('x', 'suspended'), item('y', 'done')], 1),
    topic('to release', [item('x', 'done', { to_release: true })]),
    topic('going', [item('x', 'in_progress')]),
    topic('to do', [item('x', 'todo'), item('y', 'in_progress')], 3),
    topic('to do, urgent', [item('x', 'todo')], 1),
  ])
  assert.deepEqual(sorted.map((t) => t.title), [
    'to do, urgent', 'to do', 'going', 'to release', 'suspended', 'closed', 'empty',
  ])
})
