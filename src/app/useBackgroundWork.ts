import { useEffect } from 'react'
import { runBackupIfDue } from '../db/autoBackup'
import { refreshDashboard } from '../db/dashboard'
import { startLiveCopy } from '../db/liveCopy'
import { rollDailyNoteIfNeeded } from '../db/notes'
import { usePref } from '../hooks/usePref'
import { idleFlashMinutesPref, idleTaskbarFlashPref } from '../lib/appPrefs'
import { isDesktopApp } from '../lib/desktop'
import { startIdleTrackingNudge } from '../lib/idleTrackingNudge'
import { onTimerChange } from '../lib/timer'
import { syncTimerOverlay } from '../lib/timerOverlay'

const MINUTE = 60 * 1000

/** Now, then every so often. */
function every(ms: number, work: () => unknown): () => void {
  void work()
  const id = window.setInterval(() => void work(), ms)
  return () => window.clearInterval(id)
}

/** What goes on by itself while a vault is open. */
export function useBackgroundWork(tick: number, refresh: () => void): void {
  useEffect(() => {
    // Later changes are copied as they are saved.
    void startLiveCopy()
    if (!isDesktopApp()) return
    const stopBackups = every(15 * MINUTE, runBackupIfDue)
    const stopDashboard = every(60 * MINUTE, refreshDashboard)
    return () => {
      stopBackups()
      stopDashboard()
    }
  }, [])

  // The app can stay open overnight: a new day starts a new Daily Note.
  useEffect(() => {
    const startDay = () => {
      if (document.visibilityState === 'visible' && rollDailyNoteIfNeeded().rolled) refresh()
    }
    startDay()
    document.addEventListener('visibilitychange', startDay)
    return () => document.removeEventListener('visibilitychange', startDay)
  }, [refresh])

  // The taskbar button flashes after a while without a timer.
  const [idleFlash] = usePref(idleTaskbarFlashPref)
  const [idleMinutes] = usePref(idleFlashMinutesPref)
  useEffect(
    () => (idleFlash ? startIdleTrackingNudge(idleMinutes * MINUTE) : undefined),
    [idleFlash, idleMinutes],
  )

  // Deleting the Item being tracked ends its timer too.
  useEffect(syncTimerOverlay, [tick])
  useEffect(() => onTimerChange(syncTimerOverlay), [])
}
