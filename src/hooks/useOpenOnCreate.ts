import { openOnCreatePref } from '../lib/openOnCreatePref'
import { useBoolPref } from './useBoolPref'

/** Open newly created records immediately — default on. */
export function useOpenOnCreate(): {
  openOnCreate: boolean
  setOpenOnCreate: (on: boolean) => void
} {
  const [openOnCreate, setOpenOnCreate] = useBoolPref(openOnCreatePref)
  return { openOnCreate, setOpenOnCreate }
}
