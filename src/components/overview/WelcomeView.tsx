import type { ReactNode } from 'react'
import { tr } from '../../lib/i18n/tr'
import { BrandMark } from '../common/BrandMark'
import { type AppLanguage, languagePref } from '../../lib/appPrefs'
import { usePref } from '../../hooks/usePref'

const LANGUAGES: { id: AppLanguage; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'it', label: 'Italiano' },
]

type Props = {
  busy: boolean
  onNewProject: () => void
  onDemo: () => void
  onImport: () => void
}

/** First launch, before any vault exists: language, structure, where to start. */
export function WelcomeView({ busy, onNewProject, onDemo, onImport }: Props) {
  const [lang, setLang] = usePref(languagePref)

  const choice = (
    title: string,
    hint: string,
    onClick: () => void,
    primary = false,
  ): ReactNode => (
    <button
      type="button"
      className={`welcome-choice${primary ? ' primary' : ''}`}
      disabled={busy}
      onClick={onClick}
    >
      <span>
        <strong>{title}</strong>
        <span className="welcome-hint">{hint}</span>
      </span>
      <span className="welcome-arrow" aria-hidden>
        →
      </span>
    </button>
  )

  return (
    <main className="welcome">
      <div className="welcome-body">
        <header className="welcome-head">
          <BrandMark className="welcome-logo" />
          <h1>{tr('Welcome to Twice')}</h1>
          <div className="welcome-lang" role="group" aria-label="Language / Lingua">
            {LANGUAGES.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                lang={id}
                aria-pressed={lang === id}
                onClick={() => setLang(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </header>
        <p className="welcome-lead">
          {tr('Plan your work, write everything down where you need it and find it again when you need it. Your data stays on this PC.')}
        </p>

        <h2>{tr('How your work is organised')}</h2>
        <dl className="welcome-levels">
          <div>
            <dt>{tr('Account')}</dt>
            <dd>{tr('The client')}</dd>
          </div>
          <div>
            <dt>{tr('Project')}</dt>
            <dd>{tr('One of their projects')}</dd>
          </div>
          <div>
            <dt>{tr('Topic')}</dt>
            <dd>{tr('A problem to solve')}</dd>
          </div>
          <div>
            <dt>{tr('Item')}</dt>
            <dd>{tr('The steps to solve it')}</dd>
          </div>
        </dl>

        <h2>{tr('Where do you want to start?')}</h2>
        <div className="welcome-choices">
          {choice(
            tr('Create my first project'),
            tr('Start with an empty vault, all yours'),
            onNewProject,
            true,
          )}
          {choice(tr('Look around'), tr('Explore Twice with sample data'), onDemo)}
          {choice(
            tr('Import a vault'),
            tr('You already use Twice on another PC'),
            onImport,
          )}
        </div>

        <p className="welcome-foot">
          <span className="page-help-btn unseen" aria-hidden>
            ?
          </span>
          {tr('You will find it on every page: it tells you what the page is for and how to start.')}
        </p>
      </div>
    </main>
  )
}
