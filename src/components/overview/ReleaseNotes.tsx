import { formatDate } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { releaseText, type Release } from '../../lib/releases'

/** What changed in some versions of the app. */
export function ReleaseNotes({ releases }: { releases: Release[] }) {
  const kinds = { feature: tr('New'), fix: tr('Fix'), improvement: tr('Improved') }
  return (
    <ol className="release-notes">
      {releases.map((release) => (
        <li key={release.version}>
          <header>
            <h2>
              {tr('Version ')}
              {release.version}
            </h2>
            <time className="muted small" dateTime={release.date}>
              {formatDate(release.date)}
            </time>
          </header>
          <p>{releaseText(release)}</p>
          <ul className="release-changes">
            {release.items.map((item) => (
              <li key={item.en}>
                <span className={`kind-${item.kind}`}>{kinds[item.kind]}</span>
                <span>{releaseText(item)}</span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}
