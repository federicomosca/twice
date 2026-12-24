import { IDLE_MINUTES } from './autoLockPref'

/** Minutes without a running timer before the taskbar flashes. */
const KEY = 'twice.idleFlashMinutes.v1'
export const IDLE_FLASH_MINUTES_EVENT = 'twice-idle-flash-minutes'

/** The same choices as the auto lock, without “Never”: Off does that. */
export const IDLE_FLASH_MINUTES_OPTIONS: number[] = IDLE_MINUTES.filter((m) => m > 0)
export const DEFAULT_IDLE_FLASH_MINUTES = 30

export function loadIdleFlashMinutesPref(): number {
  try {
    const minutes = Number(localStorage.getItem(KEY))
    if (IDLE_FLASH_MINUTES_OPTIONS.includes(minutes)) return minutes
  } catch {
    /* ignore */
  }
  return DEFAULT_IDLE_FLASH_MINUTES
}

export function saveIdleFlashMinutesPref(minutes: number): void {
  try {
    localStorage.setItem(KEY, String(minutes))
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(IDLE_FLASH_MINUTES_EVENT))
}
