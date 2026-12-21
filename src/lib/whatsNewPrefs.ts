import { CHANGELOG, type ChangelogEntry } from './changelogData'
import { compareSemver, normalizeVersion } from './semver'

const LAST_SEEN_KEY = 'twice.whatsNew.lastSeenVersion'
/** Set just before downloadAndInstall so the relaunch knows the prior build. */
const PENDING_FROM_KEY = 'twice.whatsNew.pendingFrom'
/** Dev/screenshot: `twice.whatsNew.demo=1` forces the page. */
export const WHATS_NEW_DEMO_KEY = 'twice.whatsNew.demo'

export type WhatsNewPayload = {
  currentVersion: string
  previousVersion: string | null
  entries: ChangelogEntry[]
}

export function loadLastSeenWhatsNewVersion(): string | null {
  try {
    const v = localStorage.getItem(LAST_SEEN_KEY)
    return v ? normalizeVersion(v) : null
  } catch {
    return null
  }
}

export function saveLastSeenWhatsNewVersion(version: string): void {
  try {
    localStorage.setItem(LAST_SEEN_KEY, normalizeVersion(version))
    localStorage.removeItem(PENDING_FROM_KEY)
  } catch {
    /* ignore */
  }
}

/** Call immediately before install + relaunch. */
export function markWhatsNewPendingFrom(previousVersion: string): void {
  try {
    localStorage.setItem(PENDING_FROM_KEY, normalizeVersion(previousVersion))
  } catch {
    /* ignore */
  }
}

export function consumeWhatsNewPendingFrom(): string | null {
  try {
    const v = localStorage.getItem(PENDING_FROM_KEY)
    if (!v) return null
    localStorage.removeItem(PENDING_FROM_KEY)
    return normalizeVersion(v)
  } catch {
    return null
  }
}

export function isWhatsNewDemoForced(): boolean {
  try {
    return localStorage.getItem(WHATS_NEW_DEMO_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Changelog entries newer than `afterVersion` up to and including `currentVersion`.
 * If `afterVersion` is null, only the current version entry (first launch of that build).
 */
export function notesSince(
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
 * Decide whether to show What’s new after boot.
 * - Demo flag → always show notes for the newest changelog entry.
 * - Else if pendingFrom or lastSeen is older than running version → show delta.
 * - First run (no lastSeen, no pending): show current version notes once.
 */
export function buildWhatsNewPayload(
  runningVersion: string,
): WhatsNewPayload | null {
  const current = normalizeVersion(runningVersion)
  if (!current || current === 'unknown' || current === 'browser') {
    // Browser/dev: fall back to newest documented release for demo/dev.
    const newest = CHANGELOG[0]
    if (!newest) return null
    if (isWhatsNewDemoForced()) {
      return {
        currentVersion: newest.version,
        previousVersion: '0.1.7',
        entries: notesSince(newest.version, '0.1.7'),
      }
    }
  }

  const version =
    !current || current === 'unknown' || current === 'browser'
      ? (CHANGELOG[0]?.version ?? '0.0.0')
      : current

  if (isWhatsNewDemoForced()) {
    const previous = '0.1.7'
    return {
      currentVersion: version,
      previousVersion: previous,
      entries: notesSince(version, previous),
    }
  }

  const pendingFrom = consumeWhatsNewPendingFrom()
  const lastSeen = loadLastSeenWhatsNewVersion()
  const previous = pendingFrom ?? lastSeen

  if (previous != null && compareSemver(previous, version) >= 0) {
    return null
  }

  const entries = notesSince(version, previous)
  if (entries.length === 0) return null

  return {
    currentVersion: version,
    previousVersion: previous,
    entries,
  }
}
