import type { ChangelogEntry, ChangelogKind } from '../../lib/changelogData'
import { formatDate } from '../../lib/formatDate'
import type { WhatsNewPayload } from '../../lib/whatsNewPrefs'
import { tr } from '../../lib/i18n/tr'

type Props = {
  payload: WhatsNewPayload
  onDismiss: () => void
}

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

function VersionBlock({ entry }: { entry: ChangelogEntry }) {
  return (
    <section className="whats-new-version" aria-labelledby={`wn-${entry.version}`}>
      <header className="whats-new-version-head">
        <h2 id={`wn-${entry.version}`}>{tr('Version ')}{entry.version}
        </h2>
        <time className="muted small" dateTime={entry.date}>
          {formatDate(entry.date)}
        </time>
      </header>
      <p className="whats-new-summary">{tr(entry.summary)}</p>
      <ul className="whats-new-list">
        {entry.items.map((item) => (
          <li key={`${entry.version}-${item.kind}-${item.text}`}>
            <span className={`whats-new-kind kind-${item.kind}`}>
              {kindLabel(item.kind)}
            </span>
            <span className="whats-new-text">{tr(item.text)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * Post-update release notes. Transient — the shell must not push this onto
 * the Back stack; dismiss with replace/clear only.
 */
export function WhatsNewView({ payload, onDismiss }: Props) {
  const fromLabel = payload.previousVersion
    ? tr('since v{0}', payload.previousVersion)
    : tr('this install')

  return (
    <div className="pane whats-new-pane">
      <header className="pane-header">
        <div>
          <p className="eyebrow">{tr('Update')}</p>
          <h1>{tr('What’s new')}</h1>
          <p className="muted small whats-new-sub">
            v{payload.currentVersion} · {fromLabel}
          </p>
        </div>
      </header>

      <div className="whats-new-body">
        {payload.entries.map((entry) => (
          <VersionBlock key={entry.version} entry={entry} />
        ))}
      </div>

      <div className="whats-new-actions">
        <button type="button" className="whats-new-continue" onClick={onDismiss}>{tr('Continue to Pickup')}</button>
      </div>
    </div>
  )
}
