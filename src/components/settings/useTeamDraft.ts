import { refreshDashboard, stopDashboard } from '../../db/dashboard'
import { getMyName, saveMyName } from '../../db/people'
import { getVaultEntityConfig, updateVaultEntityConfig } from '../../db/vaultConfig'
import { dashboardPref, type Dashboard } from '../../lib/dashboardPref'
import type { VaultEntityConfig } from '../../lib/vaultEntityConfig'
import { useFolderDraft } from './useDraft'

type Team = Pick<Dashboard, 'enabled' | 'folder' | 'language'> &
  Pick<VaultEntityConfig, 'dashboard_hide_new' | 'dashboard_show_notes'> & { name: string }

function load(): Team {
  const { enabled, folder, language } = dashboardPref.load()
  const { dashboard_hide_new, dashboard_show_notes } = getVaultEntityConfig()
  return { name: getMyName(), enabled, folder, language, dashboard_hide_new, dashboard_show_notes }
}

function persist({ name, dashboard_hide_new, dashboard_show_notes, ...dashboard }: Team): void {
  const wasEnabled = dashboardPref.load().enabled
  saveMyName(name)
  updateVaultEntityConfig({ dashboard_hide_new, dashboard_show_notes })
  dashboardPref.save(dashboard)
  if (dashboard.enabled) void refreshDashboard()
  else if (wasEnabled) void stopDashboard()
}

/** Draft of what the vault shares with the team; the page's Save / Cancel drives it. */
export const useTeamDraft = () => useFolderDraft(load, persist, (team) => team.enabled)
