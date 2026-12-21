import { isDesktopApp } from '../db/desktopStore'
import { appendCrashLog } from './crashLog'
import { isLinuxApp } from './platform'
import { markWhatsNewPendingFrom } from './whatsNewPrefs'

export type UpdateCheckResult =
  | { status: 'unavailable' }
  | { status: 'up-to-date'; currentVersion: string }
  | {
      status: 'available'
      currentVersion: string
      version: string
      notes: string
      date: string | null
    }
  | { status: 'error'; message: string }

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

async function currentAppVersion(): Promise<string> {
  const invoke = getInvoke()
  if (!invoke) return 'browser'
  try {
    return await invoke<string>('get_app_version')
  } catch {
    return 'unknown'
  }
}

/** Check GitHub Releases updater endpoint (desktop only; public repo, no token). */
export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  if (!isDesktopApp()) {
    return {
      status: 'error',
      message: 'Updates are only available in the desktop app.',
    }
  }
  // Published updates are for Windows only.
  if (isLinuxApp()) return { status: 'unavailable' }
  try {
    const { check } = await import('@tauri-apps/plugin-updater')
    const currentVersion = await currentAppVersion()
    const update = await check()
    if (!update) {
      return { status: 'up-to-date', currentVersion }
    }
    return {
      status: 'available',
      currentVersion,
      version: update.version,
      notes: update.body ?? '',
      date: update.date ?? null,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    void appendCrashLog('ERROR', `updater check: ${message}`)
    return { status: 'error', message }
  }
}

/** Download + install update, then relaunch. */
export async function installAppUpdate(): Promise<
  { ok: true } | { ok: false; message: string }
> {
  if (!isDesktopApp()) {
    return { ok: false, message: 'Desktop only' }
  }
  try {
    const { check } = await import('@tauri-apps/plugin-updater')
    const { relaunch } = await import('@tauri-apps/plugin-process')
    const update = await check()
    if (!update) {
      return { ok: false, message: 'No update available' }
    }
    const currentVersion = await currentAppVersion()
    markWhatsNewPendingFrom(currentVersion)
    await update.downloadAndInstall()
    await relaunch()
    return { ok: true }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    void appendCrashLog('ERROR', `updater install: ${message}`)
    return { ok: false, message }
  }
}

export function openReleasesPage(): void {
  window.open(
    'https://github.com/federicomosca/measure-twice/releases/latest',
    '_blank',
    'noopener,noreferrer',
  )
}

export async function getAppVersionLabel(): Promise<string> {
  if (!isDesktopApp()) return 'browser'
  return currentAppVersion()
}
