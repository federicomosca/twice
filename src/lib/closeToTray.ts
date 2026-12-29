import { saveLatestChanges } from '../vault/lockVault'
import { closeBehaviorPref } from './appPrefs'
import { isDesktopApp, tryDesktop } from './desktop'

/** Sent by the desktop side when the window closes and no choice was made yet. */
export const CLOSE_REQUESTED_EVENT = 'twice-close-requested'

/** Sent by the desktop side when the tray menu or the closed window means quit. */
export const QUIT_REQUESTED_EVENT = 'twice-quit-requested'

/** Tell the desktop side what closing the window does, as chosen in Settings. */
export async function applyCloseBehavior(): Promise<void> {
  await tryDesktop('set_close_behavior', { mode: closeBehaviorPref.load() ?? 'ask' })
}

/** Hide the window; the app stays next to the clock. */
export async function hideMainToTray(): Promise<void> {
  await tryDesktop('hide_main_window')
}

/** Save, then close the app. */
export async function quitDesktopApp(): Promise<void> {
  if (!isDesktopApp()) return
  await saveLatestChanges()
  await tryDesktop('quit_app')
}

/** The question about closing was dismissed: ask again next time. */
export async function clearDesktopCloseAsk(): Promise<void> {
  await tryDesktop('clear_close_ask')
}
