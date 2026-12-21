import {
  entrySubject,
  getAnyRunningTimer,
} from '../db/timeAndActivity'
import { isDesktopApp } from '../db/desktopStore'
import { loadTimerSession } from './timerSession'
import { loadDraft } from './draftTimer'

export type TimerOverlayState = 'running' | 'paused' | 'none'

type TauriInternals = {
  invoke: <T>(
    cmd: string,
    args?: Record<string, unknown>,
    options?: unknown,
  ) => Promise<T>
}

function getInvoke(): TauriInternals['invoke'] | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { __TAURI_INTERNALS__?: TauriInternals }
  return w.__TAURI_INTERNALS__?.invoke ?? null
}

let lastState: TimerOverlayState | null = null
let inflight: Promise<void> | null = null

async function applyOverlay(state: TimerOverlayState): Promise<void> {
  if (!isDesktopApp()) return
  const invoke = getInvoke()
  if (!invoke) return
  try {
    await invoke('set_timer_taskbar_overlay', { state })
  } catch {
    // Graceful no-op when the command / permission / OS is unavailable.
  }
}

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
  const run = async () => {
    await applyOverlay(state)
  }
  inflight = (inflight ?? Promise.resolve()).then(run, run)
}

/** Explicit set (tests / forced clear). Browser Vite: no-op. */
export function setTimerTaskbarOverlay(state: TimerOverlayState): void {
  lastState = state
  void applyOverlay(state)
}
