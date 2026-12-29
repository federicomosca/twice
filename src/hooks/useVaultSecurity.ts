import { isActiveVaultEncrypted } from '../db/client'
import { autoLockPref } from '../lib/autoLockPref'
import { usePref } from './usePref'

/** Whether the open vault is encrypted, and when vaults lock by themselves. */
export function useVaultSecurity() {
  const [autoLock] = usePref(autoLockPref)
  return { encrypted: isActiveVaultEncrypted(), ...autoLock }
}
