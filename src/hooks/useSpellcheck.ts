import { spellcheckPref } from '../lib/spellcheckPref'
import { useBoolPref } from './useBoolPref'

/** Browser spellcheck for note editors — default off. */
export function useSpellcheck(): {
  spellcheck: boolean
  setSpellcheck: (on: boolean) => void
} {
  const [spellcheck, setSpellcheck] = useBoolPref(spellcheckPref)
  return { spellcheck, setSpellcheck }
}
