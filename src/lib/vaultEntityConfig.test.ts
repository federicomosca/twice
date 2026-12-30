/** Reading the choices of a vault, also as older versions wrote them. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { languagePref } from './appPrefs.ts'
import {
  optionLabel,
  parseProjectOverrides,
  parseVaultEntityConfig,
} from './vaultEntityConfig.ts'

test('no config, or a broken one, gives the defaults', () => {
  const defaults = parseVaultEntityConfig('{}')
  assert.equal(defaults.topic_priority, true)
  for (const text of ['', '{', '[]', 'null']) {
    assert.deepEqual(parseVaultEntityConfig(text), defaults)
  }
})

test('a saved config comes back as it was', () => {
  const config = parseVaultEntityConfig('')
  config.stages[0].label_en = 'Build'
  config.stages[0].label_it = 'Costruzione'
  config.artifact_tags = ['API', 'Report']
  config.topic_priority = false
  config.custom_type = 'Riunione'
  assert.deepEqual(parseVaultEntityConfig(JSON.stringify(config)), config)
})

test('a config of an older version keeps its choices', () => {
  const config = parseVaultEntityConfig(
    JSON.stringify({
      custom_stage: true,
      artifacts: [{ id: 'API' }, { id: 'api' }, { id: ' ' }],
      priorities: [{ value: 1, label_en: 'Urgent' }],
    }),
  )
  assert.equal(config.custom_stage, null)
  assert.deepEqual(config.artifact_tags, ['API'])
  assert.deepEqual(config.priorities.map((p) => p.label_en), ['Low', 'Normal', 'Urgent'])
})

test('built-in names are translated, the words of the user are not', (t) => {
  t.mock.method(languagePref, 'load', () => 'it')
  const label = (name: string) => optionLabel({ label_en: name, label_it: name })
  assert.equal(label('In progress'), 'In corso')
  // “In” and “Pipeline” have a translation for other parts of the app.
  assert.equal(label('In'), 'In')
  assert.equal(label('Pipeline'), 'Pipeline')
  assert.equal(label(''), '')
})

test('a project decides only what it states', () => {
  const own = parseProjectOverrides('{"project_urls":false,"progress_phases":"no"}')
  assert.equal(own.project_urls, false)
  assert.equal(own.progress_phases, undefined)
  assert.equal(own.project_documents, undefined)
})
