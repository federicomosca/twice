import { flushPersist, getPersistError, persistDatabase } from './client'
import { clearOpenedDocuments } from './desktopStore'
import { tr } from '../lib/i18n/tr'

/**
 * Save, then reload the page: the key and every decrypted row leave memory and
 * the app starts again from the unlock screen. Throws, staying open, when the
 * latest changes cannot be saved.
 */
export async function lockVault(): Promise<void> {
  // Editors that save on blur do it now.
  ;(document.activeElement as HTMLElement | null)?.blur()
  persistDatabase()
  await flushPersist()
  const error = getPersistError()
  if (error) throw new Error(tr('Not locked, changes are not saved: {0}', error))
  await clearOpenedDocuments()
  window.location.reload()
}
