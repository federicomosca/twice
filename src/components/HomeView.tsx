import { formatDate } from '../lib/formatDate'
import { CHANGELOG } from '../lib/changelogData'
import { useI18n } from '../hooks/useI18n'
import { PAGE_HELP, type PageHelpId } from '../lib/pageHelp'
import type { WorkspaceSettings } from '../db/types'
import {
  DEFAULT_WORKSPACE_SETTINGS,
  workspaceShowsTimeNav,
} from '../db/queries'
import { tr } from '../lib/i18n/tr'

type Props = {
  onOpenUpdates?: () => void
  showTimeTrackingUi?: boolean
  workspaceSettings?: WorkspaceSettings
}

/**
 * Home — logo destination: feature overview and link to Updates.
 * Primary tools live in the sidebar 3×3 Home shortcuts grid (not duplicated here).
 * Full updates history lives on the dedicated Updates page.
 */
export function HomeView({
  onOpenUpdates,
  showTimeTrackingUi = true,
  workspaceSettings = DEFAULT_WORKSPACE_SETTINGS,
}: Props) {
  const { t } = useI18n()
  const latest = CHANGELOG[0]
  const showTime = showTimeTrackingUi && workspaceShowsTimeNav(workspaceSettings)
  // The same help as the “?” of each page, for the pages this vault shows.
  const pages: [PageHelpId, string, boolean][] = [
    ['pickup', t('nav.pickup'), true],
    ['projects', t('nav.projects'), true],
    ['pipeline', t('nav.pipeline'), workspaceSettings.nav_pipeline],
    ['progress', t('nav.sal'), true],
    ['time', t('nav.time'), showTime],
    ['calendar', t('nav.calendar'), workspaceSettings.nav_calendar],
    ['notes', t('nav.notes'), true],
    ['manual', tr('Knowledge'), true],
    ['books', t('nav.learn'), workspaceSettings.nav_learn],
  ]
  return (
    <div className="pane home-pane">
      <h1>{t('home.title')}</h1>
      <p className="home-lead muted">{t('home.lead')}</p>

      <section className="home-features" aria-labelledby="home-features-title">
        <h2 id="home-features-title">{t('home.features')}</h2>
        <ul className="home-features-list">
          {pages
            .filter(([, , shown]) => shown)
            .map(([page, name]) => (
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
