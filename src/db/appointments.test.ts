/** Appointments: the days they fall on, changing one day or all, turning one into an Item. */
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { resetDesktop } from '../test/fakeDesktop.ts'
import type { Appointment } from './types.ts'

const client = await import('../test/client.ts')
const q = await import('../test/queries.ts')
const { hasDays, listOccurrences, occurrences } = await import('../lib/appointments.ts')

const series = (repeat: Appointment['repeat'], day: string, repeat_until: string | null = null, skipped_days = '') =>
  ({ day, repeat, repeat_until, skipped_days })

test('each way of repeating falls on its days', () => {
  const days = (s: ReturnType<typeof series>, from: string, to: string) => occurrences(s, from, to)
  assert.deepEqual(days(series(null, '2026-12-10'), '2026-12-01', '2026-12-31'), ['2026-12-10'])
  assert.deepEqual(days(series(null, '2026-12-10'), '2026-12-11', '2026-12-31'), [])
  assert.deepEqual(days(series('daily', '2020-01-01'), '2026-12-30', '2027-01-01'), ['2026-12-30', '2026-12-31', '2027-01-01'])
  assert.deepEqual(days(series('weekdays', '2026-12-04'), '2026-12-01', '2026-12-08'), ['2026-12-04', '2026-12-07', '2026-12-08'])
  assert.deepEqual(days(series('weekly', '2026-12-07'), '2026-12-10', '2026-12-28'), ['2026-12-14', '2026-12-21', '2026-12-28'])
  // The clocks change on 28 March 2027.
  assert.deepEqual(days(series('biweekly', '2026-12-07'), '2027-03-10', '2027-04-12'), ['2027-03-15', '2027-03-29', '2027-04-12'])
  assert.deepEqual(days(series('monthly', '2026-12-31'), '2027-01-01', '2027-04-30'), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'])
  assert.deepEqual(days(series('yearly', '2024-02-29'), '2025-01-01', '2028-12-31'), ['2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29'])
})

test('a series ends, skips days, and can have none', () => {
  assert.deepEqual(
    occurrences(series('weekly', '2026-12-07', '2026-12-21', '2026-12-14'), '2026-12-01', '2027-12-31'),
    ['2026-12-07', '2026-12-21'],
  )
  assert.equal(hasDays(series('weekly', '2026-12-07', '2026-12-06')), false)
  assert.equal(hasDays(series('weekdays', '2026-12-05', '2026-12-06')), false)
  assert.equal(hasDays(series('weekly', '2026-12-07', '2026-12-07')), true)
})

beforeEach(async () => {
  resetDesktop()
  await client.openDatabase('default')
  for (const { id } of q.listAppointments()) q.deleteAppointment(id)
})

const DRAFT = {
  title: 'Call', notes: 'Bring the draft', url: ' teams.example.com/1 ', project_id: null, day: '2026-12-07',
  start_time: '10:00', end_time: '11:00', repeat: 'weekly' as const, repeat_until: '2026-12-28',
}
const shown = () =>
  listOccurrences(q.listAppointments(), '2026-12-01', '2027-01-31').map(({ day, appointment: a }) => `${day} ${a.start_time} ${a.title}`)

function create(draft: Partial<typeof DRAFT> | Record<string, unknown> = {}) {
  const id = q.createAppointment({ ...DRAFT, ...draft })
  return q.listAppointments().find((a) => a.id === id)!
}

test('one day of a series changes or goes, and the others stay', () => {
  q.updateOneDay(create(), '2026-12-14', { ...DRAFT, day: '2026-12-15', start_time: '09:00' })
  assert.deepEqual(shown(), ['2026-12-07 10:00 Call', '2026-12-15 09:00 Call', '2026-12-21 10:00 Call', '2026-12-28 10:00 Call'])
  const whole = q.listAppointments().find((a) => a.repeat)!
  q.deleteOneDay(whole, '2026-12-21')
  assert.deepEqual(shown(), ['2026-12-07 10:00 Call', '2026-12-15 09:00 Call', '2026-12-28 10:00 Call'])
})

test('the whole series moves with the day it is changed from, the days without it too', () => {
  const first = create()
  q.deleteOneDay(first, '2026-12-14')
  const saved = q.listAppointments()[0]
  q.updateAppointment(saved, '2026-12-21', { ...DRAFT, day: '2026-12-22', title: 'Moved' })
  assert.deepEqual(shown(), ['2026-12-08 10:00 Moved', '2026-12-22 10:00 Moved'])
})

test('a series with its last day gone is not kept', () => {
  q.deleteOneDay(create({ repeat_until: '2026-12-07' }), '2026-12-07')
  assert.equal(q.listAppointments().length, 0)
})

test('an appointment becomes an Item due that day, and leaves the Calendar', () => {
  const project = q.createProject({ name: 'P' })
  const place = { title: 'Do it', project_id: project.id, topic_id: null, moveTopic: false }
  const once = { ...DRAFT, repeat: null, repeat_until: null }
  const item = q.turnIntoItem(create(once), '2026-12-07', once, place)
  assert.equal(item.due_at, '2026-12-07T10:00:00')
  assert.equal(item.body, '10:00 – 11:00\n\nBring the draft')
  assert.deepEqual(q.listEntityLinks({ kind: 'item', id: item.id }, 'url').map(({ value }) => value), ['teams.example.com/1'])
  assert.deepEqual(shown(), [])

  // Of a series, only that day.
  q.turnIntoItem(create(), '2026-12-14', { ...DRAFT, day: '2026-12-14' }, place)
  assert.deepEqual(shown(), ['2026-12-07 10:00 Call', '2026-12-21 10:00 Call', '2026-12-28 10:00 Call'])
})

test('a Topic due earlier moves to the day of the Item, or keeps it back', () => {
  const project = q.createProject({ name: 'P' })
  const make = (moveTopic: boolean) => {
    const topic = q.createTopic(project.id, 'T')
    q.updateTopic(topic.id, { due_at: '2026-12-05' })
    const place = { title: 'I', project_id: project.id, topic_id: topic.id, moveTopic }
    const item = q.turnIntoItem(create(), '2026-12-07', DRAFT, place)
    return [item.due_at, q.getTopic(topic.id)!.due_at]
  }
  assert.deepEqual(make(true), ['2026-12-07T10:00:00', '2026-12-07T00:00:00'])
  assert.deepEqual(make(false), ['2026-12-05T23:59:59', '2026-12-05T00:00:00'])
})

test('without its project an appointment stays', () => {
  const project = q.createProject({ name: 'P' })
  assert.equal(create({ project_id: project.id }).projectName, 'P')
  q.deleteProject(project.id)
  assert.deepEqual(q.listAppointments().map((a) => [a.title, a.project_id, a.projectName]), [['Call', null, null]])
})
