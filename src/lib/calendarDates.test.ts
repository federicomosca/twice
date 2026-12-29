import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  calendarDaysOf,
  clampDueToParent,
  normalizeCalendarDateTime,
  normalizeCalendarDay,
  storedDueHasTime,
} from './calendarDates.ts'
import { isTopicComplete, topicStatusIconClass, topicStatusRowClass } from './itemStatus.ts'

test('normalizeCalendarDay keeps YYYY-MM-DD and strips time', () => {
  assert.equal(normalizeCalendarDay('2026-12-15'), '2026-12-15')
  assert.equal(normalizeCalendarDay('2026-12-15T09:00:00'), '2026-12-15')
  assert.equal(normalizeCalendarDay(''), null)
  assert.equal(normalizeCalendarDay(null), null)
})

test('calendarDaysOf is a start + due pair without duplicates', () => {
  assert.deepEqual(calendarDaysOf('2026-12-01', '2026-12-15'), [
    '2026-12-01',
    '2026-12-15',
  ])
  assert.deepEqual(calendarDaysOf('2026-12-15', '2026-12-15'), ['2026-12-15'])
  assert.deepEqual(calendarDaysOf(null, '2026-12-15'), ['2026-12-15'])
  assert.deepEqual(calendarDaysOf('2026-12-01', null), ['2026-12-01'])
})

test('clampDueToParent caps item due at Topic due', () => {
  assert.equal(
    clampDueToParent('2026-12-20', '2026-12-15'),
    '2026-12-15T23:59:59',
  )
  assert.equal(
    clampDueToParent('2026-12-10', '2026-12-15'),
    '2026-12-10T00:00:00',
  )
  assert.equal(
    clampDueToParent('2026-12-15T18:00:00', '2026-12-15'),
    '2026-12-15T18:00:00',
  )
  assert.equal(
    clampDueToParent('2026-12-15T18:00:00', '2026-12-15T14:00:00'),
    '2026-12-15T14:00:00',
  )
  assert.equal(clampDueToParent('2026-12-20', null), '2026-12-20T00:00:00')
  assert.equal(clampDueToParent(null, '2026-12-15'), null)
})

test('normalizeCalendarDateTime appends midnight for date-only values', () => {
  assert.equal(normalizeCalendarDateTime('2026-12-15'), '2026-12-15T00:00:00')
  assert.equal(
    normalizeCalendarDateTime('2026-12-15T09:41'),
    '2026-12-15T09:41:00',
  )
  assert.equal(storedDueHasTime('2026-12-15T00:00:00'), false)
  assert.equal(storedDueHasTime('2026-12-15T09:41:00'), true)
  assert.equal(normalizeCalendarDateTime('2026-12-15 09:41:07'), '2026-12-15T09:41:07')
  assert.equal(normalizeCalendarDateTime('T09:41'), null)
})

test('the colour of a Topic: to do, then in progress, then suspended, then done', () => {
  assert.equal(topicStatusRowClass([{ status: 'in_progress' }, { status: 'todo' }]), 'topic-status-todo')
  assert.equal(topicStatusRowClass([{ status: 'done' }, { status: 'in_progress' }]), 'topic-status-in_progress')
  assert.equal(topicStatusRowClass([{ status: 'done' }, { status: 'suspended' }]), 'topic-status-suspended')
  assert.equal(topicStatusRowClass([{ status: 'done' }]), 'topic-status-done')
})

test('a Topic with no items is grey like a finished one', () => {
  assert.equal(topicStatusRowClass([]), 'topic-status-empty')
  assert.equal(topicStatusIconClass([]), 'kind-icon item-icon done')
  assert.equal(topicStatusRowClass([{ status: 'todo' }]), 'topic-status-todo')
  assert.equal(
    topicStatusIconClass([{ status: 'suspended' }]),
    'kind-icon item-icon suspended',
  )
})

test('isTopicComplete is all items Done (and not empty)', () => {
  assert.equal(isTopicComplete([]), false)
  assert.equal(isTopicComplete([{ status: 'done' }]), true)
  assert.equal(
    isTopicComplete([{ status: 'done' }, { status: 'todo' }]),
    false,
  )
  assert.equal(
    isTopicComplete([{ status: 'done' }, { status: 'suspended' }]),
    false,
  )
})
