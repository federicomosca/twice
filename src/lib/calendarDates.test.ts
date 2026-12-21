import { migrateLegacyStorage } from './migrateLegacyStorage.ts'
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
import { defaultItemTypeForTema, defaultStageForTema } from './itemType.ts'
import {
  isTemaComplete,
  temaListStatus,
  temaStatusIconClass,
  temaStatusRowClass,
} from './itemStatus.ts'
import { matchMarkdownListPrefix } from './notesFormat.ts'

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

test('clampDueToParent caps item due at Tema due', () => {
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

test('temaListStatus prefers todo, then in progress, then suspended, then done', () => {
  assert.equal(temaListStatus([]), null)
  assert.equal(temaListStatus([{ status: 'in_progress' }]), 'in_progress')
  assert.equal(
    temaListStatus([{ status: 'todo' }, { status: 'in_progress' }]),
    'todo',
  )
  assert.equal(
    temaListStatus([{ status: 'suspended' }, { status: 'done' }]),
    'suspended',
  )
  assert.equal(temaListStatus([{ status: 'done' }]), 'done')
})

test('a Tema with no items is grey like a finished one', () => {
  assert.equal(temaStatusRowClass([]), 'tema-status-empty')
  assert.equal(temaStatusIconClass([]), 'kind-icon item-icon done')
  assert.equal(temaStatusRowClass([{ status: 'todo' }]), 'tema-status-todo')
  assert.equal(
    temaStatusIconClass([{ status: 'suspended' }]),
    'kind-icon item-icon suspended',
  )
})

test('matchMarkdownListPrefix detects - and 1. lines', () => {
  assert.deepEqual(matchMarkdownListPrefix('- hello'), {
    ordered: false,
    rest: 'hello',
  })
  assert.deepEqual(matchMarkdownListPrefix('1. hello'), {
    ordered: true,
    rest: 'hello',
  })
  assert.equal(matchMarkdownListPrefix('hello'), null)
})

test('isTemaComplete is all items Done (and not empty)', () => {
  assert.equal(isTemaComplete([]), false)
  assert.equal(isTemaComplete([{ status: 'done' }]), true)
  assert.equal(
    isTemaComplete([{ status: 'done' }, { status: 'todo' }]),
    false,
  )
  assert.equal(
    isTemaComplete([{ status: 'done' }, { status: 'suspended' }]),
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

test('type inherit copies Tema type for new items only (helper)', () => {
  assert.equal(defaultItemTypeForTema('bug_fix'), 'bug_fix')
  assert.equal(defaultItemTypeForTema('evo'), 'evo')
  assert.equal(defaultItemTypeForTema('My type'), 'My type')
  assert.equal(defaultItemTypeForTema(null), null)
  assert.equal(defaultItemTypeForTema('mixed'), null)
})

test('stage inherit copies Tema stage for new items only (helper)', () => {
  assert.equal(defaultStageForTema('sviluppo'), 'sviluppo')
  assert.equal(defaultStageForTema('Beta'), 'Beta')
  assert.equal(defaultStageForTema(null), null)
  assert.equal(defaultStageForTema(''), null)
})

test('legacy mtco.* localStorage keys are copied to twice.* once', () => {
  const store = new Map<string, string>([
    ['mtco.theme', 'dark'],
    ['mtco.workspaces.v1', '[{"id":"default"}]'],
    ['mtco.vault.a.sqlite.v5', 'DUMP'],
    ['twice.language.v1', 'it'],
    ['mtco.language.v1', 'en'],
  ])
  const fake = {
    get length() {
      return store.size
    },
    key: (i: number) => [...store.keys()][i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  }
  ;(globalThis as { localStorage?: unknown }).localStorage = fake
  migrateLegacyStorage()
  assert.equal(store.get('twice.theme'), 'dark')
  assert.equal(store.get('twice.workspaces.v1'), '[{"id":"default"}]')
  assert.equal(store.get('mtco.theme'), 'dark', 'old key kept as safety copy')
  assert.equal(store.get('twice.vault.a.sqlite.v5'), 'DUMP')
  assert.equal(store.has('mtco.vault.a.sqlite.v5'), false, 'big dump is moved')
  assert.equal(store.get('twice.language.v1'), 'it', 'existing new key wins')
  delete (globalThis as { localStorage?: unknown }).localStorage
})
