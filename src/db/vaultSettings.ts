/** The choices of a vault, to copy them into a new one. Never writes to the source. */
import {
  parseVaultEntityConfig,
  type VaultEntityConfig,
} from '../lib/vaultEntityConfig'
import { currentVaultId } from '../vault/current'
import { readVaultRow } from '../vault/openVault'
import { getVaultEntityConfig } from './vaultConfig'

export async function readVaultSettings(
  vaultId: string,
  password?: string,
): Promise<VaultEntityConfig> {
  let config: VaultEntityConfig
  if (vaultId === currentVaultId()) {
    config = getVaultEntityConfig()
  } else {
    const row = await readVaultRow(
      vaultId,
      'SELECT entity_config_json FROM vault_settings WHERE id = 1',
      password,
    )
    config = parseVaultEntityConfig(String(row?.entity_config_json ?? ''))
  }
  // Artifact names come from the source vault's work, not its settings.
  return { ...config, artifact_tags: [] }
}
