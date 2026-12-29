import assert from 'node:assert/strict'
import { test } from 'node:test'
import { visiblePipelineColumns } from './pipelineColumns.ts'

test('Pipeline shows Custom while the item custom stage is on', () => {
  assert.deepEqual(visiblePipelineColumns(true, 0), ['development', 'testing', 'production', 'custom'])
})

test('Pipeline hides an empty Custom column once the stage is off', () => {
  assert.deepEqual(visiblePipelineColumns(false, 0), ['development', 'testing', 'production'])
})

test('Pipeline keeps Custom while items are still in it, even when off', () => {
  assert.deepEqual(visiblePipelineColumns(false, 1), ['development', 'testing', 'production', 'custom'])
})
