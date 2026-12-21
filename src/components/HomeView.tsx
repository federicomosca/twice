import { formatDate } from '../lib/formatDate'
import { CHANGELOG } from '../lib/changelogData'
import { useI18n } from '../hooks/useI18n'
import type { MessageKey } from '../lib/i18n'
import { isLinuxApp } from '../lib/platform'
import { TUTORIAL_STEPS } from '../lib/tutorialSteps'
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
            <code>
              {isLinuxApp()
                ? 'workspaces/default/twice.sqlite.v5.b64'
                : 'workspaces\\default\\twice.sqlite.v5.b64'}
            </code>{' '}
            inside the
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
