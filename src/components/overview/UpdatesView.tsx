import { CHANGELOG, type ChangelogKind } from '../../lib/changelogData'
import { formatDate } from '../../lib/formatDate'
import { PaneBackNav } from '../common/PaneBackNav'
import { tr } from '../../lib/i18n/tr'

function kindLabel(kind: ChangelogKind): string {
  switch (kind) {
    case 'feature':
      return tr('New')
    case 'fix':
      return tr('Fix')
    case 'improvement':
      return tr('Improved')
  }
}

/**
 * Full product updates history (CHANGELOG). Reachable from Home —
 * not the transient What’s new overlay, and not Settings auto-updater.
 */
export function UpdatesView() {
  return (
    <div className="pane updates-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav kind={tr('Updates')} />
          <h1>{tr('Updates')}</h1>
          <p className="muted small">{tr('Version history for TWICE — newest first.')}</p>
        </div>
      </header>

      <ol className="home-updates-list updates-page-list">
        {CHANGELOG.map((entry) => (
          <li key={entry.version} className="home-updates-entry">
            <header className="home-updates-head">
              <h2 className="updates-version-title">{tr('Version ')}{entry.version}
              </h2>
              <time className="muted small" dateTime={entry.date}>
                {formatDate(entry.date)}
              </time>
            </header>
            <p className="home-updates-summary">{tr(entry.summary)}</p>
            <ul className="home-updates-items">
              {entry.items.map((item) => (
                <li key={`${entry.version}-${item.kind}-${item.text}`}>
                  <span className={`home-updates-kind kind-${item.kind}`}>
                    {kindLabel(item.kind)}
                  </span>
                  <span>{tr(item.text)}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  )
}
