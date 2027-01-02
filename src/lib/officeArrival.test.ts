import assert from 'node:assert/strict'
import { test } from 'node:test'
import { officeAskDaysPref } from './appPrefs.ts'
import { expectedLeaveAt, weekdayIndex } from './officeArrival.ts'

const storage = new Map<string, string>()
Object.assign(globalThis, {
  localStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
  },
})

test('expected leave defaults to nine hours', () => {
  assert.equal(expectedLeaveAt('2026-12-24T08:30:00'), '2026-12-24T17:30:00')
})

test('expected leave takes minutes and can cross midnight', () => {
  assert.equal(expectedLeaveAt('2026-12-24T08:30:00', 8 * 60 + 30), '2026-12-24T17:00:00')
  assert.equal(expectedLeaveAt('2026-12-24T20:00:00', 6 * 60), '2026-12-25T02:00:00')
})

test('it asks Monday to Friday until other days are chosen, even none', () => {
  assert.deepEqual(officeAskDaysPref.load(), [0, 1, 2, 3, 4])
  officeAskDaysPref.save([0, 5])
  assert.deepEqual(officeAskDaysPref.load(), [0, 5])
  officeAskDaysPref.save([])
  assert.deepEqual(officeAskDaysPref.load(), [])
})

test('the week starts on Monday', () => {
  assert.equal(weekdayIndex(new Date(2026, 11, 28)), 0)
  assert.equal(weekdayIndex(new Date(2027, 0, 3)), 6)
})
