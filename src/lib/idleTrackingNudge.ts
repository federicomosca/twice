import { getAnyRunningTimer } from '../db/timeAndActivity'
import { isDesktopApp } from '../db/desktopStore'
import { isDraftRunning } from './draftTimer'
import { DEFAULT_IDLE_FLASH_MINUTES } from './idleFlashMinutesPref'

/** Idle window used when the caller gives none; the app passes the one in Settings. */
export const IDLE_TRACKING_MS = DEFAULT_IDLE_FLASH_MINUTES * 60 * 1000

/** How many times the Windows taskbar icon flashes on nudge. */
export const IDLE_TASKBAR_FLASH_TIMES = 5

/** Poll while a timer may be running / to catch idle expiry. */
const CHECK_INTERVAL_MS = 15_000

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

async function flashTaskbarIcon(times = IDLE_TASKBAR_FLASH_TIMES): Promise<void> {
  if (!isDesktopApp()) return
  const invoke = getInvoke()
  if (!invoke) return
  try {
    await invoke('flash_taskbar_icon', { times })
  } catch {
    // Graceful no-op when the command / permission / OS is unavailable.
  }
}

export type IdleTrackingNudgeOptions = {
  /** Injected clock for tests. */
  now?: () => number
  /** Injected flash (defaults to Tauri taskbar flash). */
  flash?: (times: number) => void | Promise<void>
  /** Idle threshold override (tests). */
  idleMs?: number
  /** Poll interval override (tests). */
  checkIntervalMs?: number
}

/**
 * Hidden monitor: if no time entry is actively recording for the chosen time,
 * flash the taskbar icon 5 times (no OS notification toast).
 * Running a timer counts as activity and resets the idle clock.
 * Paused / stopped do not — once idle that long the nudge fires, then the clock
 * restarts so another nudge can occur later if still idle.
 */
export function startIdleTrackingNudge(
  options: IdleTrackingNudgeOptions = {},
): () => void {
  const nowFn = options.now ?? (() => Date.now())
  const idleMs = options.idleMs ?? IDLE_TRACKING_MS
  const checkIntervalMs = options.checkIntervalMs ?? CHECK_INTERVAL_MS
  const flash =
    options.flash ?? ((times: number) => void flashTaskbarIcon(times))

  let lastActivityAt = nowFn()
  let timer: number | null = null
  let stopped = false

  const markActivity = () => {
    lastActivityAt = nowFn()
  }

  const tick = () => {
    if (stopped) return
    try {
      if (getAnyRunningTimer() || isDraftRunning()) {
        markActivity()
        return
      }
    } catch {
      // DB not ready — wait for next tick.
      return
    }
    const idleFor = nowFn() - lastActivityAt
    if (idleFor < idleMs) return
    markActivity()
    void Promise.resolve(flash(IDLE_TASKBAR_FLASH_TIMES)).catch(() => {
      /* ignore */
    })
  }

  /** Call when the user starts / resumes / pauses / stops a timer. */
  const onTrackingEvent = () => {
    try {
      if (getAnyRunningTimer() || isDraftRunning()) {
        markActivity()
        return
      }
    } catch {
      /* ignore */
    }
    // Stop / pause: idle clock starts from this moment.
    markActivity()
  }

  timer = window.setInterval(tick, checkIntervalMs)

  const onTrackingEventListener = () => onTrackingEvent()
  window.addEventListener('twice:timer-activity', onTrackingEventListener)

  return () => {
    stopped = true
    if (timer != null) {
      window.clearInterval(timer)
      timer = null
    }
    window.removeEventListener('twice:timer-activity', onTrackingEventListener)
  }
}

/** Notify the idle monitor that timer start/pause/resume/stop happened. */
export function signalTimerActivity(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event('twice:timer-activity'))
}
