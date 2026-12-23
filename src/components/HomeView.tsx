import { formatDate } from '../lib/formatDate'
import { CHANGELOG } from '../lib/changelogData'
import { useI18n } from '../hooks/useI18n'
import { TUTORIAL_STEPS } from '../lib/tutorialSteps'
import type { WorkspaceSettings } from '../db/types'
import {
  DEFAULT_WORKSPACE_SETTINGS,
  workspaceShowsTimeNav,
} from '../db/queries'
import { tr } from '../lib/i18n/tr'

type Props = {
  importHint?: boolean
  onDismissImportHint?: () => void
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
  importHint = false,
  onDismissImportHint,
  onOpenUpdates,
  showTimeTrackingUi = true,
  workspaceSettings = DEFAULT_WORKSPACE_SETTINGS,
}: Props) {
  const { t } = useI18n()
  const latest = CHANGELOG[0]
  const showTime = showTimeTrackingUi && workspaceShowsTimeNav(workspaceSettings)
  // The first-run tour, readable again: one numbered line per step.
  const flow = TUTORIAL_STEPS.filter((step) => {
    if (step.id === 'welcome' || step.id === 'finish') return false
    const kind = step.nav?.kind
    if (kind === 'timeline') return showTime
    if (kind === 'pipeline') return workspaceSettings.nav_pipeline
    if (kind === 'calendar') return workspaceSettings.nav_calendar
    if (kind === 'lessons') return workspaceSettings.nav_learn
    return true
  })
  return (
    <div className="pane home-pane">
      <h1>{t('home.title')}</h1>
      <p className="home-lead muted">{t('home.lead')}</p>

      {importHint ? (
        <div className="desktop-import-hint" role="status">
          <p>{tr('Desktop starts with a ')}<strong>{tr('demo vault')}</strong>. Browser (Vite)
            data lives in a separate store and is not copied automatically.
          </p>
          <p className="muted small">{tr('To restore your trial data: open Vite in the same browser → Export (downloads ')}<code>.b64</code>{tr(') → here use ')}<strong>{tr('Import')}</strong>. Or
            copy the dump to{' '}
            <code>{tr('workspaces\\default\\twice.sqlite.v5.b64')}</code>{tr(' inside the data folder shown in Settings → Data, and restart.')}</p>
          {onDismissImportHint ? (
            <button
              type="button"
              className="ghost"
              onClick={onDismissImportHint}
            >{tr('Dismiss')}</button>
          ) : null}
        </div>
      ) : null}

      <section className="home-features" aria-labelledby="home-features-title">
        <h2 id="home-features-title">{t('home.features')}</h2>
        <ol className="home-features-list home-flow">
          {flow.map((step) => (
            <li key={step.id}>
              <strong>{t(step.titleKey)}</strong>
              <span>{t(step.bodyKey)}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="home-updates" aria-labelledby="home-updates-title">
        <h2 id="home-updates-title">{t('home.updates')}</h2>
        {latest ? (
          <p className="home-updates-teaser muted small">{tr('Latest: v')}{latest.version}
            {latest.date ? ` · ${formatDate(latest.date)}` : ''}
            {latest.summary ? ` — ${latest.summary}` : ''}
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
