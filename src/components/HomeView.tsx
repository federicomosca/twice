import { formatDate } from '../lib/formatDate'
import { CHANGELOG } from '../lib/changelogData'
import { useI18n } from '../hooks/useI18n'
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
  const { t } = useI18n()
  const latest = CHANGELOG[0]
  // The same help as the “?” of each page.
  const pages: [PageHelpId, string][] = [
    ['pickup', t('nav.pickup')],
    ['projects', t('nav.projects')],
    ['pipeline', t('nav.pipeline')],
    ['progress', t('nav.sal')],
    ['time', t('nav.time')],
    ['calendar', t('nav.calendar')],
    ['notes', t('nav.notes')],
    ['manual', tr('Knowledge')],
    ['books', t('nav.learn')],
  ]
  return (
    <div className="pane home-pane">
      <h1>{t('home.title')}</h1>
      <p className="home-lead muted">{t('home.lead')}</p>

      <section className="home-features" aria-labelledby="home-features-title">
        <h2 id="home-features-title">{t('home.features')}</h2>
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
        <h2 id="home-updates-title">{t('home.updates')}</h2>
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
            {t('home.openUpdates')}
          </button>
        ) : null}
      </section>
    </div>
  )
}
