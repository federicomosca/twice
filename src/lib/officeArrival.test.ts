import assert from 'node:assert/strict'
import { test } from 'node:test'
import { expectedLeaveAt } from './officeArrival.ts'

test('expected leave defaults to nine hours', () => {
  assert.equal(expectedLeaveAt('2026-12-24T08:30:00'), '2026-12-24T17:30:00')
})

test('expected leave takes minutes and can cross midnight', () => {
  assert.equal(expectedLeaveAt('2026-12-24T08:30:00', 8 * 60 + 30), '2026-12-24T17:00:00')
  assert.equal(expectedLeaveAt('2026-12-24T20:00:00', 6 * 60), '2026-12-25T02:00:00')
})
