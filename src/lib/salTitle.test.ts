import { test } from 'node:test'
import assert from 'node:assert/strict'
import { salTitle } from './salTitle'

test('the automatic SAL name carries the date in words', () => {
  for (const t of ['2026-12-23 Progress', '2026-12-23 SAL']) {
    assert.match(salTitle({ title: t }), /23 (December|Dicembre) 2026/)
  }
  assert.equal(salTitle({ title: 'Kickoff' }), 'Kickoff')
})
