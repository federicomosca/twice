import assert from 'node:assert/strict'
import { test } from 'node:test'
import { moveInOrder, sortListedItems } from './itemSort.ts'

test('a dragged Item takes the place of the one it is dropped on', () => {
  assert.deepEqual(moveInOrder(['a', 'b', 'c'], 'a', 'c'), ['b', 'c', 'a'])
  assert.deepEqual(moveInOrder(['a', 'b', 'c'], 'c', 'a'), ['c', 'a', 'b'])
  assert.deepEqual(moveInOrder(['a', 'b'], 'x', 'a'), ['a', 'b'])
})

test('manual order stays inside each status, never dragged Items last', () => {
  const item = (title: string, status: 'todo' | 'done', sort_order: number | null) => ({
    title,
    status,
    sort_order,
    priority: 2 as const,
    created_at: '',
    updated_at: '',
  })
  const sorted = sortListedItems(
    [item('new', 'todo', null), item('done', 'done', 0), item('b', 'todo', 1), item('a', 'todo', 0)],
    'manual',
    'asc',
  )
  assert.deepEqual(sorted.map((i) => i.title), ['a', 'b', 'new', 'done'])
})
