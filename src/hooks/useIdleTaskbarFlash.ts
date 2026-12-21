import { idleTaskbarFlashPref } from '../lib/idleTaskbarFlashPref'
import { useBoolPref } from './useBoolPref'

/** App Settings toggle: 23-minute idle taskbar flash. */
export function useIdleTaskbarFlash(): {
  idleTaskbarFlash: boolean
  setIdleTaskbarFlash: (on: boolean) => void
} {
  const [idleTaskbarFlash, setIdleTaskbarFlash] = useBoolPref(idleTaskbarFlashPref)
  return { idleTaskbarFlash, setIdleTaskbarFlash }
}
