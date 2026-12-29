/** The choices of a vault in a file, to bring them to another one. */
import {
  parseJsonObject,
  parseWorkspaceEntityConfig,
  type WorkspaceEntityConfig,
} from '../lib/workspaceEntityConfig'
import { tr } from '../lib/i18n/tr'
import { getWorkspaceEntityConfig } from './vaultConfig'

const FORMAT = 'twice-vault-settings'
const FORMAT_VERSION = 1

export type SettingsBackup = {
  exportedAt: string
  config: WorkspaceEntityConfig
}

export function settingsBackupFilename(): string {
  return `twice-settings-${new Date().toISOString().slice(0, 10)}.json`
}

export function buildSettingsBackup(): string {
  const backup = {
    format: FORMAT,
    format_version: FORMAT_VERSION,
    exported_at: new Date().toISOString(),
    settings: { entity_config_json: JSON.stringify(getWorkspaceEntityConfig()) },
  }
  return JSON.stringify(backup, null, 2)
}

/** Read a file written by `buildSettingsBackup`, also in an older version. */
export function parseSettingsBackup(text: string): SettingsBackup {
  const raw = parseJsonObject(text)
  if (raw.format !== FORMAT) throw new Error(tr('Not a TWICE settings backup'))
  if (typeof raw.format_version !== 'number' || raw.format_version > FORMAT_VERSION) {
    throw new Error(tr('Settings file is from a newer version of the app'))
  }
  const { entity_config_json: config } = (raw.settings ?? {}) as Record<string, unknown>
  if (typeof config !== 'string') {
    throw new Error(tr('Invalid settings file: {0}', 'entity_config_json'))
  }
  return {
    exportedAt: String(raw.exported_at ?? ''),
    config: parseWorkspaceEntityConfig(config),
  }
}
