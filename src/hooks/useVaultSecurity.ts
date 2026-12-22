import { useEffect, useState } from 'react'
import { isActiveVaultEncrypted } from '../db/client'
import { loadAutoLockPref, SECURITY_CHANGED } from '../lib/autoLockPref'

const read = () => ({
  encrypted: isActiveVaultEncrypted(),
  ...loadAutoLockPref(),
})

/** Encryption and lock settings of the open vault, kept up to date. */
export function useVaultSecurity() {
  const [state, setState] = useState(read)
  useEffect(() => {
    const update = () => setState(read())
    window.addEventListener(SECURITY_CHANGED, update)
    return () => window.removeEventListener(SECURITY_CHANGED, update)
  }, [])
  return state
}
