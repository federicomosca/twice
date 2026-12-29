import { isDesktopApp } from '../db/desktopStore'
import { saveLatestChanges } from '../db/lockVault'
import type { CloseBehavior } from './closeBehaviorPref'

type TauriInternals = {
  invoke: <T>(
    cmd: string,
    args?: Record<string, unknown>,
    options?: unknown,
  ) => Promise<T>
}

function getInvoke(): TauriInternals['invoke'] | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { __TAURI_INTERNALS__?: TauriInternals }
  return w.__TAURI_INTERNALS__?.invoke ?? null
}

async function invokeDesktop(
  cmd: string,
  args?: Record<string, unknown>,
): Promise<void> {
  const invoke = getInvoke()
  if (!invoke) return
  try {
    await invoke(cmd, args)
  } catch {
    // Graceful no-op when the command / permission / OS is unavailable.
  }
}

/** Push the JS preference into the Rust close interceptor. */
export async function syncDesktopCloseBehavior(
  behavior: CloseBehavior | null,
): Promise<void> {
  if (!isDesktopApp()) return
  await invokeDesktop('set_close_behavior', {
    mode: behavior ?? 'ask',
  })
}

/** Hide the main window; app stays in the system tray. */
export async function hideMainToTray(): Promise<void> {
  if (!isDesktopApp()) return
  await invokeDesktop('hide_main_window')
}

/** Save, then fully exit the desktop app (tray + windows). */
export async function quitDesktopApp(): Promise<void> {
  if (!isDesktopApp()) return
  await saveLatestChanges()
  await invokeDesktop('quit_app')
}

/** Clear the in-flight first-close ask flag (cancel / Escape). */
export async function clearDesktopCloseAsk(): Promise<void> {
  if (!isDesktopApp()) return
  await invokeDesktop('clear_close_ask')
}

/** CustomEvent name dispatched from Rust on first close (ask mode). */
export const CLOSE_REQUESTED_EVENT = 'twice-close-requested'

/** Dispatched from Rust when the tray menu or the closed window means quit. */
export const QUIT_REQUESTED_EVENT = 'twice-quit-requested'
