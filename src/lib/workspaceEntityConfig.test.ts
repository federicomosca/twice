/** Reading the choices of a vault, also as older versions wrote them. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  defaultWorkspaceEntityConfig,
  parseProjectOverrides,
  parseWorkspaceEntityConfig,
} from './workspaceEntityConfig.ts'

test('no config, or a broken one, gives the defaults', () => {
  const defaults = defaultWorkspaceEntityConfig()
  for (const text of ['', '{', '[]', 'null']) {
    assert.deepEqual(parseWorkspaceEntityConfig(text), defaults)
  }
})

test('a saved config comes back as it was', () => {
  const config = defaultWorkspaceEntityConfig()
  config.stages[0].label_en = 'Build'
  config.stages[0].label_it = 'Costruzione'
  config.artifact_tags = ['API', 'Report']
  config.tema_priority = false
  config.item_custom_type = true
  assert.deepEqual(parseWorkspaceEntityConfig(JSON.stringify(config)), config)
})

test('a config of an older version keeps its choices', () => {
  const config = parseWorkspaceEntityConfig(
    JSON.stringify({
      custom_stage: true,
      artifacts: [{ id: 'API' }, { id: 'api' }, { id: ' ' }],
      priorities: [{ value: 1, label_en: 'Urgent' }],
    }),
  )
  assert.equal(config.tema_custom_stage, true)
  assert.equal(config.item_custom_stage, true)
  assert.equal(config.item_custom_type, false)
  assert.deepEqual(config.artifact_tags, ['API'])
  assert.deepEqual(config.priorities.map((p) => p.label_en), ['Low', 'Normal', 'Urgent'])
})

test('a project decides only what it states', () => {
  const own = parseProjectOverrides('{"project_urls":false,"sal_phases":"no"}')
  assert.equal(own.project_urls, false)
  assert.equal(own.sal_phases, undefined)
  assert.equal(own.project_documents, undefined)
})
