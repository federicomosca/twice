import { useCallback, useEffect } from 'react'
import { isDesktopApp, setAutoLock } from '../db/desktopStore'
import { lockVault } from '../db/lockVault'
import { useVaultSecurity } from '../hooks/useVaultSecurity'
import { IconLock } from './KindIcons'
import { tr } from '../lib/i18n/tr'

/** Round lock button, and the automatic lock. Only for encrypted vaults. */
export function VaultLock({ onError }: { onError: (message: string) => void }) {
  const { encrypted, onWindowsLock, idleMinutes } = useVaultSecurity()

  const lock = useCallback(() => {
    lockVault().catch((err) =>
      onError(err instanceof Error ? err.message : String(err)),
    )
  }, [onError])

  useEffect(() => {
    if (!isDesktopApp()) return
    void setAutoLock(
      encrypted && onWindowsLock,
      encrypted ? idleMinutes : 0,
    ).catch((err) => onError(String(err)))
  }, [encrypted, onWindowsLock, idleMinutes, onError])

  useEffect(() => {
    if (!encrypted) return
    window.addEventListener('twice-lock-requested', lock)
    return () => window.removeEventListener('twice-lock-requested', lock)
  }, [encrypted, lock])

  if (!encrypted) return null
  return (
    <button
      type="button"
      className="vault-lock-btn"
      title={tr('Lock vault')}
      aria-label={tr('Lock vault')}
      onClick={lock}
    >
      <IconLock className="kind-icon" />
    </button>
  )
}
