import { CHANGELOG, type ChangelogEntry } from './changelogData'
import { boolPref, pref } from './pref'
import { compareSemver, normalizeVersion } from './semver'

const version = (stored: string | null) => (stored ? normalizeVersion(stored) : null)
const lastSeenPref = pref('twice.whatsNew.lastSeenVersion', version)
/** The version before an update, noted just before installing it. */
const pendingFromPref = pref('twice.whatsNew.pendingFrom', version, (v) => v ?? '')
/** For screenshots: `twice.whatsNew.demo` = 1 always shows the page. */
const demoPref = boolPref('twice.whatsNew.demo', false)
const DEMO_FROM = '0.1.7'

export type WhatsNewPayload = {
  currentVersion: string
  previousVersion: string | null
  entries: ChangelogEntry[]
}

export function saveLastSeenWhatsNewVersion(seen: string): void {
  lastSeenPref.save(normalizeVersion(seen))
  pendingFromPref.save(null)
}

/** Call just before installing an update. */
export function markWhatsNewPendingFrom(previousVersion: string): void {
  pendingFromPref.save(normalizeVersion(previousVersion))
}

/**
 * Changelog entries newer than `afterVersion` up to and including `currentVersion`.
 * If `afterVersion` is null, only the current version entry (first launch of that build).
 */
function notesSince(
  currentVersion: string,
  afterVersion: string | null,
): ChangelogEntry[] {
  const current = normalizeVersion(currentVersion)
  return CHANGELOG.filter((entry) => {
    if (compareSemver(entry.version, current) > 0) return false
    if (compareSemver(entry.version, current) === 0) return true
    if (afterVersion == null) return false
    return compareSemver(entry.version, afterVersion) > 0
  })
}

/**
 * What to show after an update: the entries since the version seen last, or
 * those of this version on the first start. Null when there is nothing new. In a
 * browser the app has no version: the newest entry counts as the current one.
 */
export function buildWhatsNewPayload(runningVersion: string): WhatsNewPayload | null {
  const running = normalizeVersion(runningVersion)
  const known = running && running !== 'unknown' && running !== 'browser'
  const currentVersion = known ? running : CHANGELOG[0].version
  if (demoPref.load()) {
    const entries = notesSince(currentVersion, DEMO_FROM)
    return { currentVersion, previousVersion: DEMO_FROM, entries }
  }

  const previousVersion = pendingFromPref.load() ?? lastSeenPref.load()
  pendingFromPref.save(null)
  if (previousVersion && compareSemver(previousVersion, currentVersion) >= 0) return null
  const entries = notesSince(currentVersion, previousVersion)
  return entries.length ? { currentVersion, previousVersion, entries } : null
}
