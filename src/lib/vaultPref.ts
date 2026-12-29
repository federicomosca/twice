import { jsonPref, withDefaults } from './pref'
import { getActiveWorkspaceId } from './workspaces'

/**
 * Settings about one vault kept on this computer, because they hold folders and
 * differ from PC to PC. `save` changes only the fields given.
 */
export function vaultPref<T extends object>(
  name: string,
  defaults: T,
  complete: (value: T, vaultId: string) => T = (value) => value,
): {
  load: (vaultId?: string) => T
  save: (patch: Partial<T>, vaultId?: string) => T
} {
  const of = (vaultId: string) =>
    jsonPref<T>(`twice.${name}.v1.${vaultId}`, (stored) => withDefaults(defaults, stored))
  const load = (vaultId = getActiveWorkspaceId()) => of(vaultId).load()
  return {
    load,
    save(patch, vaultId = getActiveWorkspaceId()) {
      const next = complete({ ...load(vaultId), ...patch }, vaultId)
      of(vaultId).save(next)
      return next
    },
  }
}
