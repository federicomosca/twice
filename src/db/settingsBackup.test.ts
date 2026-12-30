/** The vault settings saved to a file and read back. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import '../test/fakeDesktop.ts'

test('settings go to a file and come back; other files are refused', async () => {
  const client = await import('../test/client.ts')
  const { createVault } = await import('../vault/registry.ts')
  await client.openDatabase(createVault('A').id)
  const q = await import('../test/queries.ts')
  const { buildSettingsBackup, parseSettingsBackup } = await import('./settingsBackup.ts')
  q.updateVaultEntityConfig({ artifact_tags: ['API'], topic_priority: false })

  await client.flushPersist()

  const { config } = parseSettingsBackup(buildSettingsBackup())
  assert.deepEqual(config, q.getVaultEntityConfig())
  assert.equal(config.topic_priority, false)

  assert.throws(() => parseSettingsBackup('not json'))
  assert.throws(() => parseSettingsBackup('{"format":"other"}'))
  assert.throws(() =>
    parseSettingsBackup('{"format":"twice-vault-settings","format_version":99}'),
  )
  // Before 3.3 the names in it were others.
  assert.throws(
    () => parseSettingsBackup('{"format":"twice-vault-settings","format_version":1,"settings":{}}'),
    /before 3\.3/,
  )
  assert.throws(
    () => parseSettingsBackup('{"format":"twice-vault-settings","format_version":2,"settings":{}}'),
    /Invalid settings file/,
  )
})
