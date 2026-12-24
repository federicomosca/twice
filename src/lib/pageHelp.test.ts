import assert from 'node:assert/strict'
import { test } from 'node:test'
import { IT } from './i18n/it.ts'
import { PAGE_HELP } from './pageHelp.ts'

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
