import {
  entrySubject,
  getAnyRunningTimer,
} from '../db/timeAndActivity'
import { tryDesktop } from './desktop'
import { loadTimerSession } from './timerSession'
import { loadDraft } from './draftTimer'

type TimerOverlayState = 'running' | 'paused' | 'none'

let lastState: TimerOverlayState | null = null
let inflight: Promise<unknown> | null = null

/** Derive overlay from DB + pause session and push to the Windows taskbar. */
export function syncTimerTaskbarOverlay(): void {
  let state: TimerOverlayState = 'none'
  try {
    const running = getAnyRunningTimer()
    if (running && entrySubject(running)) {
      state = 'running'
    } else {
      const draft = loadDraft()
      if (draft) {
        state = draft.runningSince ? 'running' : 'paused'
      } else {
        const session = loadTimerSession()
        if (session?.status === 'paused') state = 'paused'
      }
    }
  } catch {
    state = 'none'
  }

  if (state === lastState) return
  lastState = state
  const run = () => tryDesktop('set_timer_taskbar_overlay', { state })
  inflight = (inflight ?? Promise.resolve()).then(run, run)
}
