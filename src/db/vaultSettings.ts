/** Settings of a vault, to copy them into a new one. Never writes to the source. */
import { loadAutoLockPref, type AutoLockPref } from '../lib/autoLockPref'
import {
  parseWorkspaceEntityConfig,
  serializeWorkspaceEntityConfig,
} from '../lib/workspaceEntityConfig'
import { getOpenVaultId, readVaultRow } from './client'
import {
  DEFAULT_WORKSPACE_SETTINGS,
  getWorkspaceSettings,
  mapWorkspaceSettings,
} from './queries'
import type { WorkspaceSettings } from './types'

export type CopiedSettings = {
  settings: WorkspaceSettings
  autoLock: AutoLockPref
}

export async function readVaultSettings(
  workspaceId: string,
  password?: string,
): Promise<CopiedSettings> {
  let settings: WorkspaceSettings
  if (workspaceId === getOpenVaultId()) {
    settings = getWorkspaceSettings()
  } else {
    const row = await readVaultRow(
      workspaceId,
      'SELECT * FROM workspace_settings WHERE id = 1',
      password,
    )
    settings = row
      ? mapWorkspaceSettings(row)
      : { ...DEFAULT_WORKSPACE_SETTINGS }
  }
  const config = parseWorkspaceEntityConfig(settings.entity_config_json)
  return {
    settings: {
      ...settings,
      // Points at a row of the source vault.
      default_project_template_id: null,
      // Artifact names come from the source vault's work, not its settings.
      entity_config_json: serializeWorkspaceEntityConfig({
        ...config,
        artifact_tags: [],
      }),
    },
    autoLock: loadAutoLockPref(workspaceId),
  }
}
