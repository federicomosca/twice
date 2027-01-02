/** The preferences changed in Settings, together: they apply on Save. */
import {
  checkOnStartupPref,
  closeBehaviorPref,
  defaultPagePref,
  exportAllEncryptPref,
  idleFlashMinutesPref,
  idleTaskbarFlashPref,
  languagePref,
  officeArrivalPref,
  officeAskDaysPref,
  officeMinutesPref,
  openAtLoginPref,
  openOnCreatePref,
  spellcheckPref,
  themePref,
  vaultModePref,
} from '../../lib/appPrefs'
import { autoLockPref } from '../../lib/autoLockPref'
import { pageHelpPref } from '../../lib/pageHelp'
import type { Pref } from '../../lib/pref'
import { shortcutsPref } from '../../lib/shortcutPref'
import { sameJson } from './useDraft'

/** A new choice goes in `appPrefs.ts`, then here. */
const PREFS = {
  theme: themePref,
  language: languagePref,
  spellcheck: spellcheckPref,
  openOnCreate: openOnCreatePref,
  closeBehavior: closeBehaviorPref,
  officeArrival: officeArrivalPref,
  officeAskDays: officeAskDaysPref,
  officeMinutes: officeMinutesPref,
  defaultPage: defaultPagePref,
  vaultMode: vaultModePref,
  idleTaskbarFlash: idleTaskbarFlashPref,
  idleFlashMinutes: idleFlashMinutesPref,
  autoLock: autoLockPref,
  openAtLogin: openAtLoginPref,
  pageHelp: pageHelpPref,
  checkOnStartup: checkOnStartupPref,
  exportAllEncrypt: exportAllEncryptPref,
  shortcuts: shortcutsPref,
}
type Prefs = {
  [K in keyof typeof PREFS]: (typeof PREFS)[K] extends Pref<infer T> ? T : never
}
const PREF_NAMES = Object.keys(PREFS) as (keyof Prefs)[]

export const loadPrefs = () =>
  Object.fromEntries(PREF_NAMES.map((name) => [name, PREFS[name].load()])) as Prefs

export function savePrefs(next: Prefs): void {
  const saved = loadPrefs()
  for (const name of PREF_NAMES) {
    if (!sameJson(next[name], saved[name])) (PREFS[name] as Pref<unknown>).save(next[name])
  }
}

/** What each section of Settings receives. */
export type SectionProps = {
  draft: Prefs
  patch: (next: Partial<Prefs>) => void
}
