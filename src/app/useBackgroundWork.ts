import { useEffect } from 'react'
import { tidyFiles } from '../vault/attachments'
import { runBackupIfDue } from '../vault/autoBackup'
import { refreshDashboard } from '../db/dashboard'
import { startLiveCopy } from '../vault/liveCopy'
import { openTodayNote } from '../db/notes'
import { usePref } from '../hooks/usePref'
import { idleFlashMinutesPref, idleTaskbarFlashPref } from '../lib/appPrefs'
import { isDesktopApp } from '../lib/desktop'
import { errorDetail } from '../lib/errors'
import { tr } from '../lib/i18n/tr'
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
export function useBackgroundWork(
  tick: number,
  refresh: () => void,
  flash: (message: string) => void,
): void {
  useEffect(() => {
    const tidy = () =>
      tidyFiles().then(
        (moved) => moved && flash(tr('{0} document(s) now have a file of their own: saving is quick again', moved)),
        (err) => flash(tr('The files of the documents are not in their place yet: {0}. TWICE will try again.', errorDetail(err))),
      )
    // Once the vault is lighter. Later changes are copied as they are saved.
    void tidy().then(startLiveCopy)
    if (!isDesktopApp()) return
    const tidying = window.setInterval(tidy, 60 * MINUTE)
    const stopBackups = every(15 * MINUTE, runBackupIfDue)
    const stopDashboard = every(60 * MINUTE, refreshDashboard)
    return () => {
      window.clearInterval(tidying)
      stopBackups()
      stopDashboard()
    }
  }, [flash])

  // The app can stay open overnight: a new day starts a new Daily Note.
  useEffect(() => {
    const startDay = () => {
      if (document.visibilityState === 'visible' && openTodayNote().newDay) refresh()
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
