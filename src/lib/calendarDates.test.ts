import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  clampDueToParent,
  normalizeCalendarDateTime,
  normalizeCalendarDay,
  storedDueHasTime,
} from './calendarDates.ts'

test('normalizeCalendarDay keeps YYYY-MM-DD and strips time', () => {
  assert.equal(normalizeCalendarDay('2026-12-15'), '2026-12-15')
  assert.equal(normalizeCalendarDay('2026-12-15T09:00:00'), '2026-12-15')
  assert.equal(normalizeCalendarDay(''), null)
  assert.equal(normalizeCalendarDay(null), null)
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
