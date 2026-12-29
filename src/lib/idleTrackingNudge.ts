import { getAnyRunningTimer } from '../db/timeAndActivity'
import { tryDesktop } from './desktop'
import { isDraftRunning } from './draftTimer'

const FLASH_TIMES = 5
const CHECK_INTERVAL_MS = 15_000
const ACTIVITY_EVENT = 'twice:timer-activity'

function isTracking(): boolean {
  try {
    return Boolean(getAnyRunningTimer()) || isDraftRunning()
  } catch {
    // The vault is not open yet: not the user's idle time.
    return true
  }
}

/**
 * Flash the taskbar icon when no timer has been running for `idleMs`, and again
 * after each further `idleMs`. Returns how to stop.
 */
export function startIdleTrackingNudge(idleMs: number): () => void {
  let lastActivityAt = Date.now()
  const restart = () => {
    lastActivityAt = Date.now()
  }
  const timer = window.setInterval(() => {
    if (isTracking()) return restart()
    if (Date.now() - lastActivityAt < idleMs) return
    restart()
    void tryDesktop('flash_taskbar_icon', { times: FLASH_TIMES })
  }, CHECK_INTERVAL_MS)
  window.addEventListener(ACTIVITY_EVENT, restart)
  return () => {
    window.clearInterval(timer)
    window.removeEventListener(ACTIVITY_EVENT, restart)
  }
}

/** A timer was started, paused or stopped: the idle time starts again. */
export function signalTimerActivity(): void {
  window.dispatchEvent(new Event(ACTIVITY_EVENT))
}
