/** The choices of a vault, to copy them into a new one. Never writes to the source. */
import {
  parseWorkspaceEntityConfig,
  type WorkspaceEntityConfig,
} from '../lib/workspaceEntityConfig'
import { getOpenVaultId, readVaultRow } from './client'
import { getWorkspaceEntityConfig } from './vaultConfig'

export async function readVaultSettings(
  workspaceId: string,
  password?: string,
): Promise<WorkspaceEntityConfig> {
  let config: WorkspaceEntityConfig
  if (workspaceId === getOpenVaultId()) {
    config = getWorkspaceEntityConfig()
  } else {
    const row = await readVaultRow(
      workspaceId,
      'SELECT entity_config_json FROM workspace_settings WHERE id = 1',
      password,
    )
    config = parseWorkspaceEntityConfig(String(row?.entity_config_json ?? ''))
  }
  // Artifact names come from the source vault's work, not its settings.
  return { ...config, artifact_tags: [] }
}
