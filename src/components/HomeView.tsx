import { formatDate } from '../lib/formatDate'
import { CHANGELOG } from '../lib/changelogData'
import { useI18n } from '../hooks/useI18n'
import type { MessageKey } from '../lib/i18n'
import type { WorkspaceSettings } from '../db/types'
import {
  DEFAULT_WORKSPACE_SETTINGS,
  workspaceShowsTimeNav,
} from '../db/queries'

type Props = {
  importHint?: boolean
  onDismissImportHint?: () => void
  onOpenUpdates?: () => void
  showTimeTrackingUi?: boolean
  accountsEnabled?: boolean
  workspaceSettings?: WorkspaceSettings
}

type FeatureDef = {
  titleKey: MessageKey
  bodyKey: MessageKey
  /** Hide when time-tracking UI is off. */
  timeOnly?: boolean
  pipelineOnly?: boolean
}

const FEATURES: FeatureDef[] = [
  {
    titleKey: 'home.feature.tree.title',
    bodyKey: 'home.feature.tree.body',
  },
  {
    titleKey: 'home.feature.pickup.title',
    bodyKey: 'home.feature.pickup.body',
  },
  {
    titleKey: 'home.feature.pipeline.title',
    bodyKey: 'home.feature.pipeline.body',
    pipelineOnly: true,
  },
  {
    titleKey: 'home.feature.sal.title',
    bodyKey: 'home.feature.sal.body',
  },
  {
    titleKey: 'home.feature.time.title',
    bodyKey: 'home.feature.time.body',
    timeOnly: true,
  },
  {
    titleKey: 'home.feature.notes.title',
    bodyKey: 'home.feature.notes.body',
  },
  {
    titleKey: 'home.feature.workspaces.title',
    bodyKey: 'home.feature.workspaces.body',
  },
]

/** Aligned with prefs + PR #41 (nav/editor); Alt+P = Pickup. */
const SHORTCUTS: Array<{
  keys: string[]
  orKey?: string
  labelKey?: MessageKey
  /** English fallback label when not a message key (editor actions stay EN/IT via key). */
  label?: string
  timeOnly?: boolean
  accountsOnly?: boolean
  learnOnly?: boolean
  calendarOnly?: boolean
}> = [
  { keys: ['Alt', 'K'], label: 'New tema' },
  { keys: ['Alt', 'I'], label: 'New item' },
  { keys: ['Alt', 'P'], labelKey: 'nav.pickup' },
  { keys: ['Alt', 'A'], label: 'New account', accountsOnly: true },
  { keys: ['Alt', 'S'], label: 'Today’s SAL' },
  { keys: ['Alt', 'L'], labelKey: 'nav.learn', learnOnly: true },
  { keys: ['Alt', 'N'], labelKey: 'nav.notes' },
  { keys: ['Alt', 'C'], labelKey: 'nav.calendar', calendarOnly: true },
  { keys: ['Alt', 'T'], labelKey: 'nav.time', timeOnly: true },
  { keys: ['Alt', 'E'], label: 'Quick switcher' },
  { keys: ['Alt', '←'], orKey: '→', label: 'Back / forward' },
  { keys: ['Alt', 'B'], label: 'Checkbox' },
  { keys: ['Alt', 'U'], label: 'Bullet list' },
  { keys: ['Alt', 'O'], label: 'Numbered list' },
  { keys: ['Alt', '↑'], orKey: '↓', label: 'Move line' },
  { keys: ['Alt', '1'], label: 'Heading H1' },
  { keys: ['Alt', '2'], label: 'Heading H2' },
  { keys: ['Alt', '3'], label: 'Heading H3' },
]

/**
 * Home — logo destination: feature overview, link to Updates, keyboard shortcuts.
 * Primary tools live in the sidebar 3×3 Home shortcuts grid (not duplicated here).
 * Full updates history lives on the dedicated Updates page.
 */
export function HomeView({
  importHint = false,
  onDismissImportHint,
  onOpenUpdates,
  showTimeTrackingUi = true,
  accountsEnabled = true,
  workspaceSettings = DEFAULT_WORKSPACE_SETTINGS,
}: Props) {
  const { t } = useI18n()
  const latest = CHANGELOG[0]
  const showTime = showTimeTrackingUi && workspaceShowsTimeNav(workspaceSettings)
  const features = FEATURES.filter((f) => {
    if (f.timeOnly && !showTime) return false
    if (f.pipelineOnly && !workspaceSettings.nav_pipeline) return false
    return true
  })
  const shortcuts = SHORTCUTS.filter((s) => {
    if (s.timeOnly && !showTime) return false
    if (s.accountsOnly && !accountsEnabled) return false
    if (s.learnOnly && !workspaceSettings.nav_learn) return false
    if (s.calendarOnly && !workspaceSettings.nav_calendar) return false
    return true
  })

  return (
    <div className="pane home-pane">
      <h1>{t('home.title')}</h1>
      <p className="home-lead muted">{t('home.lead')}</p>

      {importHint ? (
        <div className="desktop-import-hint" role="status">
          <p>
            Desktop starts with a <strong>demo vault</strong>. Browser (Vite)
            data lives in a separate store and is not copied automatically.
          </p>
          <p className="muted small">
            To restore your trial data: open Vite in the same browser → Export
            (downloads <code>.b64</code>) → here use <strong>Import</strong>. Or
            copy the dump to{' '}
            <code>workspaces\default\twice.sqlite.v5.b64</code> inside the
            data folder shown in Settings → Data, and restart.
          </p>
          {onDismissImportHint ? (
            <button
              type="button"
              className="ghost"
              onClick={onDismissImportHint}
            >
              Dismiss
            </button>
          ) : null}
        </div>
      ) : null}

      <section className="home-features" aria-labelledby="home-features-title">
        <h2 id="home-features-title">{t('home.features')}</h2>
        <ul className="home-features-list">
          {features.map((f) => (
            <li key={f.titleKey}>
              <strong>{t(f.titleKey)}</strong>
              <span>{t(f.bodyKey)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="home-updates" aria-labelledby="home-updates-title">
        <h2 id="home-updates-title">{t('home.updates')}</h2>
        {latest ? (
          <p className="home-updates-teaser muted small">
            Latest: v{latest.version}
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

      <div className="shortcuts-card">
        <h2>{t('home.shortcuts')}</h2>
        <ul>
          {shortcuts.map((s) => (
            <li key={s.keys.join('+') + (s.orKey ?? '') + (s.labelKey ?? s.label)}>
              {s.keys.map((k, i) => (
                <span key={`${k}-${i}`}>
                  {i > 0 ? '+' : null}
                  <kbd>{k}</kbd>
                </span>
              ))}
              {s.orKey ? (
                <>
                  /<kbd>{s.orKey}</kbd>
                </>
              ) : null}{' '}
              {s.labelKey ? t(s.labelKey) : s.label}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
