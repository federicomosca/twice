import { useEffect, useState } from 'react'
import { checkOnStartupPref } from '../lib/appPrefs'
import { checkForAppUpdate } from '../lib/appUpdater'
import { isDesktopApp } from '../lib/desktop'

/** Coming back to the window checks again, but not more often than this. */
const CHECK_AGAIN_MS = 4 * 60 * 60 * 1000

/**
 * The version that can be installed, looked for when a vault opens and then now
 * and then, if Settings allow it. Settings can also check at once, and set it.
 */
export function useNewVersion(vaultIsOpen: boolean) {
  const [newVersion, setNewVersion] = useState<string | null>(null)
  useEffect(() => {
    if (!vaultIsOpen || !isDesktopApp()) return
    let lastCheck = 0
    const check = () => {
      if (!checkOnStartupPref.load()) return
      lastCheck = Date.now()
      // Without a network, what was known stays.
      checkForAppUpdate().then(setNewVersion, () => {})
    }
    const comeBack = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastCheck > CHECK_AGAIN_MS) check()
    }
    check()
    document.addEventListener('visibilitychange', comeBack)
    window.addEventListener('focus', comeBack)
    return () => {
      document.removeEventListener('visibilitychange', comeBack)
      window.removeEventListener('focus', comeBack)
    }
  }, [vaultIsOpen])
  return [newVersion, setNewVersion] as const
}
