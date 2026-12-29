import { flushPersist, saveVault } from './saveVault'
import { clearOpenedDocuments } from './desktopStore'
import { tr } from '../lib/i18n/tr'

/** The editors that save when they are left do it now. */
const leaveEditor = () => (document.activeElement as HTMLElement | null)?.blur()

/** Save what is being typed too, before the page goes away. */
export async function saveLatestChanges(): Promise<void> {
  leaveEditor()
  await flushPersist()
}

/**
 * Save, then reload the page: the key and every decrypted row leave memory and
 * the app starts again from the unlock screen. Throws, staying open, when the
 * latest changes cannot be saved.
 */
export async function lockVault(): Promise<void> {
  leaveEditor()
  const failure = await saveVault()
  if (failure !== null) throw new Error(tr('Not locked, changes are not saved: {0}', failure))
  await clearOpenedDocuments()
  window.location.reload()
}
