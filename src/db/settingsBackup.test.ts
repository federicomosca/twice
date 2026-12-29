/** The vault settings saved to a file and read back. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import '../test/fakeDesktop.ts'

test('settings go to a file and come back; other files are refused', async () => {
  const client = await import('./client.ts')
  const { createWorkspace } = await import('../lib/workspaces.ts')
  await client.switchDatabaseWorkspace(createWorkspace('A').id, { welcomeIfEmpty: false })
  const q = await import('../test/queries.ts')
  const { buildSettingsBackup, parseSettingsBackup } = await import('./settingsBackup.ts')
  q.updateWorkspaceEntityConfig({ artifact_tags: ['API'], tema_priority: false })

  await client.flushPersist()

  const { config } = parseSettingsBackup(buildSettingsBackup())
  assert.deepEqual(config, q.getWorkspaceEntityConfig())
  assert.equal(config.tema_priority, false)

  assert.throws(() => parseSettingsBackup('not json'))
  assert.throws(() => parseSettingsBackup('{"format":"other"}'))
  assert.throws(() =>
    parseSettingsBackup('{"format":"twice-vault-settings","format_version":99}'),
  )
  assert.throws(() =>
    parseSettingsBackup('{"format":"twice-vault-settings","format_version":1,"settings":{}}'),
  )
})
