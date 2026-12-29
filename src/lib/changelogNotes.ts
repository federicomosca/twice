import { CHANGELOG } from './changelogData'
import { normalizeVersion } from './semver'
import { getAppVersionLabel } from './appUpdater'
import { isDesktopApp } from './desktop'

/** Running app version for What’s new (desktop invoke, else newest changelog). */
export async function resolveRunningAppVersion(): Promise<string> {
  if (isDesktopApp()) {
    const label = await getAppVersionLabel()
    const v = normalizeVersion(label)
    if (v && v !== 'unknown' && v !== 'browser') return v
  }
  return CHANGELOG[0]?.version ?? '0.0.0'
}
