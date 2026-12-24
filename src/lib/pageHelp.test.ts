import assert from 'node:assert/strict'
import { test } from 'node:test'
import { IT } from './i18n/it.ts'
import type { WorkspaceSettings } from '../db/types.ts'
import { PAGE_HELP, reachableHelpPages } from './pageHelp.ts'

test('the help of every page is translated, bold words included', () => {
  for (const [page, { question, about, start }] of Object.entries(PAGE_HELP)) {
    for (const text of [question, about, start]) {
      const italian = IT[text]
      assert.ok(italian, `${page}: "${text}" has no Italian`)
      assert.equal(
        italian.split('**').length,
        text.split('**').length,
        `${page}: bold words differ`,
      )
    }
  }
})

test('the pages a vault hides are not waited for', () => {
  const all = {
    nav_pipeline: true,
    show_time_tracking: true,
    nav_calendar: true,
    nav_learn: true,
    accounts_enabled: true,
  } as WorkspaceSettings
  assert.equal(reachableHelpPages(all).length, Object.keys(PAGE_HELP).length)
  const some = reachableHelpPages({ ...all, nav_learn: false, accounts_enabled: false })
  for (const page of ['books', 'accounts', 'account'] as const) {
    assert.ok(!some.includes(page))
  }
  assert.ok(some.includes('pickup'))
})
