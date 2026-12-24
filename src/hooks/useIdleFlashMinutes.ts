import { useSyncExternalStore } from 'react'
import {
  IDLE_FLASH_MINUTES_EVENT,
  loadIdleFlashMinutesPref,
} from '../lib/idleFlashMinutesPref'

function subscribe(onChange: () => void) {
  window.addEventListener(IDLE_FLASH_MINUTES_EVENT, onChange)
  return () => window.removeEventListener(IDLE_FLASH_MINUTES_EVENT, onChange)
}

/** The saved delay, following changes made in Settings. */
export function useIdleFlashMinutes(): number {
  return useSyncExternalStore(subscribe, loadIdleFlashMinutesPref)
}
