import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  clockDuration,
  groupRows,
  MAX_SLICES,
  rowsInPath,
  toCsv,
  toSlices,
  type ReportRow,
} from './timeReport.ts'

const row = (patch: Partial<ReportRow>): ReportRow => ({
  day: '2026-12-21',
  accountId: 'a',
  accountName: 'Acme',
  projectId: 'p',
  projectName: 'Portal',
  topicId: 't',
  topicTitle: 'Login',
  itemId: 'i',
  itemTitle: 'Fix',
  ms: 3_600_000,
  ...patch,
})

test('groups add up per level, largest first', () => {
  const rows = [
    row({}),
    row({ projectId: 'q', projectName: 'Shop', ms: 7_200_000 }),
    row({ ms: 1_800_000 }),
  ]
  assert.deepEqual(
    groupRows(rows, 'project').map((g) => [g.name, g.ms]),
    [['Shop', 7_200_000], ['Portal', 5_400_000]],
  )
  assert.equal(rowsInPath(rows, [{ level: 'project', id: 'q', name: 'Shop' }]).length, 1)
})

test('loose Items and Topic timers keep apart', () => {
  const rows = [
    row({ topicId: '', topicTitle: 'Quick Items' }),
    row({ topicId: '', topicTitle: 'Quick Items', projectId: 'q' }),
    row({ itemId: '', itemTitle: '' }),
  ]
  assert.equal(groupRows(rows, 'topic').length, 3)
  assert.ok(groupRows(rows, 'item').some((g) => g.name === 'Login'))
})

test('small groups are gathered and percentages add up to 100', () => {
  const rows = Array.from({ length: 10 }, (_, i) =>
    row({ projectId: `p${i}`, projectName: `P${i}`, ms: (10 - i) * 1000 }),
  )
  const slices = toSlices(groupRows(rows, 'project'), 'Other')
  assert.equal(slices.length, MAX_SLICES)
  assert.equal(slices.at(-1)!.name, 'Other')
  assert.equal(slices.at(-1)!.rest.length, 4)
  assert.equal(slices.reduce((n, s) => n + s.percent, 0), 100)
  const thirds = toSlices(groupRows(rows.slice(0, 3).map((r) => ({ ...r, ms: 1000 })), 'project'), 'Other')
  assert.equal(thirds.reduce((n, s) => n + s.percent, 0), 100)
})

test('CSV merges a day’s Item, quotes and disarms formulas', () => {
  assert.equal(clockDuration(3_723_000), '1:02:03')
  const csv = toCsv(
    [row({ itemTitle: '=SUM(A1)' }), row({ itemTitle: '=SUM(A1)' }), row({ day: '2026-12-22', itemId: 'j', itemTitle: 'a;"b"' })],
    ['Date', 'Account', 'Project', 'Topic', 'Item', 'Duration'],
    ';',
  )
  assert.equal(
    csv,
    '\uFEFFDate;Account;Project;Topic;Item;Duration\r\n' +
      "2026-12-21;Acme;Portal;Login;'=SUM(A1);2:00:00\r\n" +
      '2026-12-22;Acme;Portal;Login;"a;""b""";1:00:00\r\n',
  )
})
