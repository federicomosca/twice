import { saveLatestChanges } from '../db/lockVault'
import { isDesktopApp, tryDesktop } from './desktop'
import { appendCrashLog } from './crashLog'
import { markWhatsNewPendingFrom } from './whatsNewPrefs'
import { tr } from './i18n/tr'
import { errorDetail } from './errors'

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

async function currentAppVersion(): Promise<string> {
  return (await tryDesktop<string>('get_app_version')) ?? 'unknown'
}

/** Check GitHub Releases updater endpoint (desktop only; public repo, no token). */
export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  if (!isDesktopApp()) {
    return {
      status: 'error',
      message: tr('Updates are only available in the desktop app.'),
    }
  }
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
    const message = errorDetail(err)
    void appendCrashLog('ERROR', `updater check: ${message}`)
    return { status: 'error', message }
  }
}

/** Download + install update, then relaunch. */
export async function installAppUpdate(): Promise<
  { ok: true } | { ok: false; message: string }
> {
  if (!isDesktopApp()) {
    return { ok: false, message: tr('Desktop only') }
  }
  try {
    const { check } = await import('@tauri-apps/plugin-updater')
    const { relaunch } = await import('@tauri-apps/plugin-process')
    // The request to GitHub can fail once and work right after: retry once.
    const fetchUpdate = async () => {
      const update = await check()
      await update?.download()
      return update
    }
    const update = await fetchUpdate().catch(async (err) => {
      void appendCrashLog('WARN', `updater download, retrying: ${String(err)}`)
      await new Promise((resolve) => setTimeout(resolve, 1500))
      return fetchUpdate()
    })
    if (!update) {
      void appendCrashLog('WARN', 'updater install: no update found')
      return { ok: false, message: tr('No update available') }
    }
    const currentVersion = await currentAppVersion()
    markWhatsNewPendingFrom(currentVersion)
    // The installer closes the app.
    await saveLatestChanges()
    await update.install()
    await relaunch()
    return { ok: true }
  } catch (err) {
    const message = errorDetail(err)
    void appendCrashLog('ERROR', `updater install: ${message}`)
    return { ok: false, message }
  }
}

export function openReleasesPage(): void {
  window.open(
    'https://github.com/federicomosca/twice/releases/latest',
    '_blank',
    'noopener,noreferrer',
  )
}

export async function getAppVersionLabel(): Promise<string> {
  if (!isDesktopApp()) return 'browser'
  return currentAppVersion()
}
