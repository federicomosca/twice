/** The vault settings saved to a file and read back. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import '../test/fakeDesktop.ts'

test('settings go to a file and come back; other files are refused', async () => {
  const client = await import('./client.ts')
  const { createVault } = await import('../lib/vaults.ts')
  await client.switchDatabaseVault(createVault('A').id, { welcomeIfEmpty: false })
  const q = await import('../test/queries.ts')
  const { buildSettingsBackup, parseSettingsBackup } = await import('./settingsBackup.ts')
  q.updateVaultEntityConfig({ artifact_tags: ['API'], topic_priority: false })

  await client.flushPersist()

  const { config } = parseSettingsBackup(buildSettingsBackup())
  assert.deepEqual(config, q.getVaultEntityConfig())
  assert.equal(config.topic_priority, false)

  // Written by 3.2.0 or before, with the names of then.
  const older = parseSettingsBackup(
    JSON.stringify({
      format: 'twice-vault-settings',
      format_version: 1,
      settings: {
        entity_config_json:
          '{"stages":[{"id":"sviluppo","label_en":"Build","label_it":"Fare"}],"tema_priority":false}',
      },
    }),
  )
  assert.equal(older.config.stages[0].label_en, 'Build')
  assert.equal(older.config.topic_priority, false)

  assert.throws(() => parseSettingsBackup('not json'))
  assert.throws(() => parseSettingsBackup('{"format":"other"}'))
  assert.throws(() =>
    parseSettingsBackup('{"format":"twice-vault-settings","format_version":99}'),
  )
  assert.throws(() =>
    parseSettingsBackup('{"format":"twice-vault-settings","format_version":1,"settings":{}}'),
  )
})
