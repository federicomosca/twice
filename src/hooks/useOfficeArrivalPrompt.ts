import { officeArrivalPref } from '../lib/officeArrivalPref'
import { useBoolPref } from './useBoolPref'

/** Office arrival prompt on first open of a weekday — default off. */
export function useOfficeArrivalPrompt(): {
  officeArrivalPrompt: boolean
  setOfficeArrivalPrompt: (on: boolean) => void
} {
  const [officeArrivalPrompt, setOfficeArrivalPrompt] = useBoolPref(officeArrivalPref)
  return { officeArrivalPrompt, setOfficeArrivalPrompt }
}
