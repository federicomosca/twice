/** New versions of the app, from GitHub Releases. In the desktop app only. */
import { saveLatestChanges } from '../vault/lockVault'
import { appendCrashLog } from './crashLog'
import { errorDetail } from './errors'
import { tr } from './i18n/tr'

/** The version to install, or null when this is the latest one. */
export async function checkForAppUpdate(): Promise<string | null> {
  try {
    const { check } = await import('@tauri-apps/plugin-updater')
    return (await check())?.version ?? null
  } catch (err) {
    void appendCrashLog('ERROR', `updater check: ${errorDetail(err)}`)
    throw err
  }
}

/** Download and install it, then start the app again. */
export async function installAppUpdate(): Promise<void> {
  try {
    const { check } = await import('@tauri-apps/plugin-updater')
    const { relaunch } = await import('@tauri-apps/plugin-process')
    const download = async () => {
      const update = await check()
      await update?.download()
      return update
    }
    // The request to GitHub can fail once and work right after: retry once.
    const update = await download().catch(async (err) => {
      void appendCrashLog('WARN', `updater download, retrying: ${errorDetail(err)}`)
      await new Promise((resolve) => setTimeout(resolve, 1500))
      return download()
    })
    if (!update) throw new Error(tr('No update available'))
    // The installer closes the app.
    await saveLatestChanges()
    await update.install()
    await relaunch()
  } catch (err) {
    void appendCrashLog('ERROR', `updater install: ${errorDetail(err)}`)
    throw err
  }
}

export function openReleasesPage(): void {
  window.open(
    'https://github.com/federicomosca/twice/releases/latest',
    '_blank',
    'noopener,noreferrer',
  )
}
