/** The release notes (`changelog.json`), and which ones are new since the last time. */
import { version } from '../../package.json'
import { languagePref } from './appPrefs'
import { pref } from './pref'

/** A test keeps it the same as the version of the desktop side. */
export const APP_VERSION = version

type Text = { en: string; it: string }

export type Release = Text & {
  version: string
  date: string
  items: (Text & { kind: 'feature' | 'fix' | 'improvement' })[]
}

/** Newest first. They are a tenth of the app, so they load only where they are shown. */
export async function loadReleases(): Promise<Release[]> {
  return (await import('../changelog.json')).default as Release[]
}

export const releaseText = (text: Text): string => text[languagePref.load()]

const lastSeenPref = pref('twice.whatsNew.lastSeenVersion', (stored) => stored)

const compareVersions = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true })

export type News = { since: string | null; releases: Release[] }

/** What changed since the version used last. Null when it is still the same one. */
export async function loadNews(): Promise<News | null> {
  const since = lastSeenPref.load()
  if (since && compareVersions(since, APP_VERSION) >= 0) return null
  const releases = (await loadReleases()).filter(
    (release) =>
      release.version === APP_VERSION ||
      (since &&
        compareVersions(release.version, since) > 0 &&
        compareVersions(release.version, APP_VERSION) < 0),
  )
  return releases.length ? { since, releases } : null
}

export const markNewsSeen = (): void => lastSeenPref.save(APP_VERSION)
