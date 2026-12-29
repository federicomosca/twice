import { tryDesktop } from './desktop'
import { currentTimer, onTimerChange } from './timer'

const FLASH_TIMES = 5
const CHECK_INTERVAL_MS = 15_000

/**
 * Flash the taskbar icon when no timer has been running for `idleMs`, and again
 * after each further `idleMs`. Returns how to stop.
 */
export function startIdleTrackingNudge(idleMs: number): () => void {
  let idleSince = Date.now()
  const restart = () => {
    idleSince = Date.now()
  }
  const check = window.setInterval(() => {
    if (currentTimer()?.running) return restart()
    if (Date.now() - idleSince < idleMs) return
    restart()
    void tryDesktop('flash_taskbar_icon', { times: FLASH_TIMES })
  }, CHECK_INTERVAL_MS)
  const stopListening = onTimerChange(restart)
  return () => {
    window.clearInterval(check)
    stopListening()
  }
}
