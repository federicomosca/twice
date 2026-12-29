import { APP_VERSION, type News } from '../../lib/releases'
import { tr } from '../../lib/i18n/tr'
import { ReleaseNotes } from './ReleaseNotes'

/** Shown once after an update, in place of the page. “Back” never leads here. */
export function WhatsNewView({ news, onDismiss }: { news: News; onDismiss: () => void }) {
  return (
    <div className="pane whats-new-pane">
      <header className="pane-header">
        <div>
          <p className="eyebrow">{tr('Update')}</p>
          <h1>{tr('What’s new')}</h1>
          <p className="muted small">
            v{APP_VERSION} · {news.since ? tr('since v{0}', news.since) : tr('this install')}
          </p>
        </div>
      </header>
      <ReleaseNotes releases={news.releases} />
      <div className="whats-new-actions">
        <button type="button" className="whats-new-continue" onClick={onDismiss}>
          {tr('Continue to Pickup')}
        </button>
      </div>
    </div>
  )
}
