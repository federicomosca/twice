import { tryDesktop } from './desktop'
import { currentTimer } from './timer'

type Overlay = 'running' | 'paused' | 'none'

let shown: Overlay | null = null
let pending: Promise<unknown> = Promise.resolve()

/** Show on the taskbar icon whether the timer is running or paused. */
export function syncTimerOverlay(): void {
  const timer = currentTimer()
  const state = !timer ? 'none' : timer.running ? 'running' : 'paused'
  if (state === shown) return
  shown = state
  // One after the other, so that the last one wins.
  const send = () => tryDesktop('set_timer_taskbar_overlay', { state })
  pending = pending.then(send, send)
}
