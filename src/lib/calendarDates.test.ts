import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  calendarDaysOf,
  clampDueToParent,
  combineDue,
  isOnCalendarDay,
  localCalendarDayOf,
  normalizeCalendarDateTime,
  normalizeCalendarDay,
  prefillDueFromDay,
  storedDueHasTime,
} from './calendarDates.ts'
import { formatLocalDay } from './formatDate.ts'
import { defaultItemTypeForTopic, defaultStageForTopic } from './itemType.ts'
import {
  isTopicComplete,
  topicListStatus,
  topicStatusIconClass,
  topicStatusRowClass,
} from './itemStatus.ts'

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

test('isOnCalendarDay matches either date', () => {
  assert.equal(isOnCalendarDay('2026-12-01', '2026-12-15', '2026-12-01'), true)
  assert.equal(isOnCalendarDay('2026-12-01', '2026-12-15', '2026-12-15'), true)
  assert.equal(isOnCalendarDay('2026-12-01', '2026-12-15', '2026-12-08'), false)
})

test('prefillDueFromDay sets only due from the selected day', () => {
  assert.deepEqual(prefillDueFromDay('2026-12-15'), {
    due_at: '2026-12-15T00:00:00',
  })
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
  assert.equal(
    combineDue('2026-12-15', '14:30', true),
    '2026-12-15T14:30:00',
  )
  assert.equal(combineDue('2026-12-15', '14:30', false), '2026-12-15T00:00:00')
})

test('topicListStatus prefers todo, then in progress, then suspended, then done', () => {
  assert.equal(topicListStatus([]), null)
  assert.equal(topicListStatus([{ status: 'in_progress' }]), 'in_progress')
  assert.equal(
    topicListStatus([{ status: 'todo' }, { status: 'in_progress' }]),
    'todo',
  )
  assert.equal(
    topicListStatus([{ status: 'suspended' }, { status: 'done' }]),
    'suspended',
  )
  assert.equal(topicListStatus([{ status: 'done' }]), 'done')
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

test('localCalendarDayOf keeps date-only values and uses local day of instants', () => {
  assert.equal(localCalendarDayOf('2026-12-15'), '2026-12-15')
  assert.equal(
    localCalendarDayOf('2026-06-15T12:00:00'),
    formatLocalDay(new Date('2026-06-15T12:00:00Z')),
  )
  assert.equal(localCalendarDayOf(null, new Date(2026, 4, 5, 23, 0, 0)), '2026-05-05')
})

test('type inherit copies Topic type for new items only (helper)', () => {
  assert.equal(defaultItemTypeForTopic('bug_fix'), 'bug_fix')
  assert.equal(defaultItemTypeForTopic('evo'), 'evo')
  assert.equal(defaultItemTypeForTopic('My type'), 'My type')
  assert.equal(defaultItemTypeForTopic(null), null)
  assert.equal(defaultItemTypeForTopic('mixed'), null)
})

test('stage inherit copies Topic stage for new items only (helper)', () => {
  assert.equal(defaultStageForTopic('development'), 'development')
  assert.equal(defaultStageForTopic('Beta'), 'Beta')
  assert.equal(defaultStageForTopic(null), null)
  assert.equal(defaultStageForTopic(''), null)
})
