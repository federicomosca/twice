import assert from 'node:assert/strict'
import { test } from 'node:test'
import { topicItemsToGo, visiblePipelineColumns } from './pipelineColumns.ts'

test('Pipeline shows Custom while the item custom stage is on', () => {
  assert.deepEqual(visiblePipelineColumns(true, 0), ['development', 'testing', 'production', 'custom'])
})

test('Pipeline hides an empty Custom column once the stage is off', () => {
  assert.deepEqual(visiblePipelineColumns(false, 0), ['development', 'testing', 'production'])
})

test('Pipeline keeps Custom while items are still in it, even when off', () => {
  assert.deepEqual(visiblePipelineColumns(false, 1), ['development', 'testing', 'production', 'custom'])
})

test('a Topic counts what still keeps it open', () => {
  const released = { status: 'done', to_release: true, stage: 'production' }
  const plain = { status: 'done', to_release: false, stage: null }
  assert.equal(topicItemsToGo([released, plain]), 0)
  assert.equal(topicItemsToGo([released, { ...plain, status: 'todo' }]), 1)
  assert.equal(
    topicItemsToGo([{ ...released, stage: 'testing' }, { ...plain, status: 'suspended' }]),
    2,
  )
})
