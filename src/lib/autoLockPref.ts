import { IDLE_MINUTES } from './appPrefs'
import { jsonPref } from './pref'

/** When every encrypted vault locks by itself; 0 minutes = never. */
type AutoLock = {
  onWindowsLock: boolean
  idleMinutes: number
}

export const autoLockPref = jsonPref<AutoLock>(
  'twice.autoLock.v2',
  ({ onWindowsLock, idleMinutes }) => ({
    onWindowsLock: onWindowsLock === true,
    idleMinutes: IDLE_MINUTES.find((minutes) => minutes === idleMinutes) ?? 0,
  }),
)
