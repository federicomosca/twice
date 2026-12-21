import { useCallback, useEffect, useRef, useState } from 'react'
import { isDesktopApp } from '../db/desktopStore'
import {
  checkForAppUpdate,
  installAppUpdate,
  type UpdateCheckResult,
} from '../lib/appUpdater'
import { loadCheckOnStartup } from '../lib/updaterPrefs'

export type AvailableUpdateInfo = {
  version: string
  currentVersion: string
  notes: string
}

/** Throttle quiet re-checks when the window becomes visible again. */
const FOCUS_RECHECK_MS = 4 * 60 * 60 * 1000

/** Dev/screenshot helper: localStorage `twice.updater.demoBadge=1` forces the badge. */
const DEMO_KEY = 'twice.updater.demoBadge'

function availableFromResult(
  result: UpdateCheckResult,
): AvailableUpdateInfo | null {
  if (result.status !== 'available') return null
  return {
    version: result.version,
    currentVersion: result.currentVersion,
    notes: result.notes,
  }
}

/**
 * Quiet update awareness for the desktop shell badge.
 * Auto-checks only when Settings → “Check on startup” is on; Settings
 * manual checks can also surface the badge via `reportFromSettings`.
 */
function readDemoBadge(): AvailableUpdateInfo | null {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(DEMO_KEY) === '1') {
      return {
        version: '0.1.6',
        currentVersion: '0.1.5',
        notes: '',
      }
    }
  } catch {
    /* ignore */
  }
  return null
}

export function useUpdateAvailable(ready: boolean) {
  const [available, setAvailable] = useState<AvailableUpdateInfo | null>(
    readDemoBadge,
  )
  const [installing, setInstalling] = useState(false)
  const lastCheckRef = useRef(0)
  const checkingRef = useRef(false)

  const applyResult = useCallback((result: UpdateCheckResult) => {
    const info = availableFromResult(result)
    setAvailable(info)
    return info
  }, [])

  const quietCheck = useCallback(async () => {
    if (!isDesktopApp()) return null
    if (checkingRef.current) return null
    checkingRef.current = true
    try {
      const result = await checkForAppUpdate()
      lastCheckRef.current = Date.now()
      // Keep an existing badge on transient network/auth errors.
      if (result.status === 'error' || result.status === 'unavailable') {
        return null
      }
      return applyResult(result)
    } finally {
      checkingRef.current = false
    }
  }, [applyResult])

  const reportFromSettings = useCallback(
    (result: UpdateCheckResult) => {
      if (result.status === 'available') {
        applyResult(result)
      } else if (result.status === 'up-to-date') {
        setAvailable(null)
      }
    },
    [applyResult],
  )

  // Startup quiet check — only when the pref is on.
  useEffect(() => {
    if (!ready || !isDesktopApp() || !loadCheckOnStartup()) return
    let cancelled = false
    void quietCheck().then(() => {
      if (cancelled) return
    })
    return () => {
      cancelled = true
    }
  }, [ready, quietCheck])

  // Focus / visibility re-check (throttled), same pref gate.
  useEffect(() => {
    if (!ready || !isDesktopApp()) return
    const onVis = () => {
      if (document.visibilityState !== 'visible') return
      if (!loadCheckOnStartup()) return
      if (Date.now() - lastCheckRef.current < FOCUS_RECHECK_MS) return
      void quietCheck()
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('focus', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('focus', onVis)
    }
  }, [ready, quietCheck])

  const install = useCallback(async () => {
    setInstalling(true)
    const result = await installAppUpdate()
    if (!result.ok) {
      setInstalling(false)
    }
    // On success the app relaunches.
    return result
  }, [])

  return {
    available,
    installing,
    install,
    reportFromSettings,
  }
}
