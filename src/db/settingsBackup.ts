/** The choices of a vault in a file, to bring them to another one. */
import {
  parseJsonObject,
  parseVaultEntityConfig,
  type VaultEntityConfig,
} from '../lib/vaultEntityConfig'
import { formatLocalDay } from '../lib/formatDate'
import { tr } from '../lib/i18n/tr'
import { renameConfig } from '../oldVersions/names'
import { getVaultEntityConfig } from './vaultConfig'

const FORMAT = 'twice-vault-settings'
/** 2: the names changed after 3.2.0 (see `oldVersions/names.ts`). */
const FORMAT_VERSION = 2

export type SettingsBackup = {
  exportedAt: string
  config: VaultEntityConfig
}

export function settingsBackupFilename(): string {
  return `twice-settings-${formatLocalDay()}.json`
}

export function buildSettingsBackup(): string {
  const backup = {
    format: FORMAT,
    format_version: FORMAT_VERSION,
    exported_at: new Date().toISOString(),
    settings: { entity_config_json: JSON.stringify(getVaultEntityConfig()) },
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
    config: parseVaultEntityConfig(raw.format_version < 2 ? renameConfig(config) : config),
  }
}
