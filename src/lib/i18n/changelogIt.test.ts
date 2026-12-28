import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CHANGELOG } from '../changelogData.ts'
import { CHANGELOG_IT } from './changelogIt.ts'

test('every release note has its Italian', () => {
  const missing = CHANGELOG.flatMap((e) => [e.summary, ...e.items.map((i) => i.text)])
    .filter((text) => !CHANGELOG_IT[text])
  assert.deepEqual(missing, [])
})
