import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Item, Tree } from '../db/types.ts'
import { languagePref } from './appPrefs.ts'
import { formatLocalDay } from './formatDate.ts'
import { daysAfter, isLate, listDue, longDay, nearDay, timeLeft } from './today.ts'

const storage = new Map<string, string>()
Object.assign(globalThis, {
  localStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
  },
})

const item = (id: string, due_at: string | null, status: Item['status'] = 'todo') =>
  ({ id, title: id, due_at, status }) as Item

const topic = (id: string, due_at: string, items: Item[]) => ({ id, title: id, due_at, items })

const tree = {
  accounts: [
    {
      name: 'Acme',
      color: '#123456',
      projects: [
        {
          name: 'Site',
          topics: [
            topic('open topic', '2026-12-30', [item('tomorrow', '2026-12-30T09:00:00'), item('no day', null)]),
            topic('closed topic', '2026-12-30', [item('done', '2026-12-29', 'done')]),
          ],
          looseItems: [
            item('far', '2027-02-01'),
            item('suspended', '2026-12-29', 'suspended'),
            item('late', '2026-12-01', 'in_progress'),
          ],
        },
      ],
    },
  ],
  unassigned: [],
} as unknown as Tree

test('late: open work, from the day after it was due', () => {
  const today = formatLocalDay()
  const yesterday = `${daysAfter(today, -1)}T18:00:00`
  assert.equal(isLate(item('a', yesterday)), true)
  assert.equal(isLate(item('b', yesterday, 'in_progress')), true)
  assert.equal(isLate(item('c', yesterday, 'suspended')), false)
  assert.equal(isLate(item('d', yesterday, 'done')), false)
  assert.equal(isLate(item('e', `${today}T00:00:00`)), false)
  assert.equal(isLate(item('f', null)), false)
})

test('what is due: only open work, the late first', () => {
  const ids = (withTopics: boolean) => listDue(tree, '2027-01-05', withTopics).map(({ id }) => id)
  assert.deepEqual(ids(true), ['late', 'open topic', 'tomorrow'])
  assert.deepEqual(ids(false), ['late', 'tomorrow'])
  assert.deepEqual(listDue(tree, '2026-12-05', true), [
    { id: 'late', title: 'late', item: item('late', '2026-12-01', 'in_progress'), day: '2026-12-01', place: 'Acme · Site', accountColor: '#123456' },
  ])
})

test('a day is written as near as it is, also across the year', () => {
  const near = (day: string) => nearDay(day, '2026-12-29')
  assert.deepEqual(
    ['2026-12-14', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-05', '2027-01-06'].map(near),
    ['14 dec', 'Yesterday', 'Today', 'Tomorrow', 'Thu 31', 'Tue 5', '6 jan'],
  )
})

test('how far a due date is, also across the year and the change of hour', () => {
  assert.deepEqual(
    ['2026-12-26', '2026-12-28', '2026-12-29', '2026-12-30', '2027-01-02'].map((due) => timeLeft(due, '2026-12-29')),
    ['3 days late', '1 day late', 'due today', 'due tomorrow', '4 days left'],
  )
  assert.equal(timeLeft('2027-03-30', '2027-03-27'), '3 days left')
})

test('the day of today is written in the language of the app', () => {
  assert.equal(longDay('2026-12-29'), 'Tuesday 29 December')
  languagePref.save('it')
  assert.equal(longDay('2026-12-29'), 'Martedì 29 dicembre')
})
