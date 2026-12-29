import { formatDate } from '../lib/formatDate'
import { CHANGELOG } from '../lib/changelogData'
import { PAGE_HELP, type PageHelpId } from '../lib/pageHelp'
import { tr } from '../lib/i18n/tr'

type Props = {
  onOpenUpdates?: () => void
}

/**
 * Home — logo destination: feature overview and link to Updates.
 * Primary tools live in the sidebar 3×3 Home shortcuts grid (not duplicated here).
 * Full updates history lives on the dedicated Updates page.
 */
export function HomeView({
  onOpenUpdates,
}: Props) {
  const latest = CHANGELOG[0]
  // The same help as the “?” of each page.
  const pages: [PageHelpId, string][] = [
    ['pickup', tr('Pickup')],
    ['projects', tr('Projects')],
    ['pipeline', tr('Pipeline')],
    ['progress', tr('Progress')],
    ['time', tr('Time')],
    ['calendar', tr('Calendar')],
    ['notes', tr('Notes')],
    ['manual', tr('Knowledge')],
    ['books', tr('Books')],
  ]
  return (
    <div className="pane home-pane">
      <h1>{tr('Home')}</h1>
      <p className="home-lead muted">{tr('Local work hub for accounts, projects, Topics, and Items — with Pickup, Pipeline, Progress, time tracking, notes, and Books.')}</p>

      <section className="home-features" aria-labelledby="home-features-title">
        <h2 id="home-features-title">{tr('How it works')}</h2>
        <ul className="home-features-list">
          {pages.map(([page, name]) => (
            <li key={page}>
              <strong>
                {name} · {tr(PAGE_HELP[page].question)}
              </strong>
              <span>{tr(PAGE_HELP[page].about)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="home-updates" aria-labelledby="home-updates-title">
        <h2 id="home-updates-title">{tr('Updates')}</h2>
        {latest ? (
          <p className="home-updates-teaser muted small">{tr('Latest: v')}{latest.version}
            {latest.date ? ` · ${formatDate(latest.date)}` : ''}
            {latest.summary ? ` — ${tr(latest.summary)}` : ''}
          </p>
        ) : null}
        {onOpenUpdates ? (
          <button
            type="button"
            className="home-updates-open"
            onClick={onOpenUpdates}
          >
            {tr('Open updates history')}
          </button>
        ) : null}
      </section>
    </div>
  )
}
