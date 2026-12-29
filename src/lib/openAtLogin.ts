import { errorDetail } from './errors'
import { openAtLoginPref } from './appPrefs'
import { appendCrashLog } from './crashLog'
import { invokeDesktop, isDesktopApp } from './desktop'

/** Tell Windows whether to open the app at login, as chosen in Settings. */
export async function applyOpenAtLogin(): Promise<void> {
  if (!isDesktopApp()) return
  try {
    await invokeDesktop('set_open_at_login', { enable: openAtLoginPref.load() })
  } catch (err) {
    void appendCrashLog('WARN', `set_open_at_login: ${errorDetail(err)}`)
  }
}
