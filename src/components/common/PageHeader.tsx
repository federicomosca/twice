import type { ReactNode } from 'react'
import { useApp } from '../../app/AppContext'
import type { NavSelection } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { navTitle } from '../../lib/navLabel'
import type { PageHelpId } from '../../lib/pageHelp'
import { PageHelp } from './PageHelp'
import { TitleInput } from './TitleInput'

type BackProps = {
  /** What the page shows, e.g. Topic. Left out when the title says it. */
  kind?: string
  kindIcon?: ReactNode
  /** Where Back goes when this is the first page opened. */
  fallback?: NavSelection
  /** The records it belongs to, from the outermost: account, project… */
  crumbs?: ({ label: string; page: NavSelection } | null | undefined)[]
}

type PageHeaderProps = BackProps & {
  title: ReactNode
  help?: PageHelpId
  /** At the end of the title row. */
  beside?: ReactNode
  /** The buttons at the right. */
  actions?: ReactNode
  /** Under the title. */
  children?: ReactNode
}

/** The top of a page: the way back, its title with the “?”, its buttons. */
export function PageHeader({ title, help, beside, actions, children, ...back }: PageHeaderProps) {
  return (
    <header className="pane-header">
      <div>
        <BackNav {...back} />
        <div className="page-title">
          <h1>{title}</h1>
          {help ? <PageHelp page={help} /> : null}
          {beside}
        </div>
        {children}
      </div>
      {actions ? <div className="pane-actions">{actions}</div> : null}
    </header>
  )
}

type RecordHeaderProps = BackProps & {
  title: string
  /** Of the title field, for screen readers. */
  titleLabel: string
  onRename: (title: string) => void
  beforeTitle?: ReactNode
  /** The title is only a placeholder: typing replaces it. */
  selectTitle?: boolean
  help: PageHelpId
  actions: ReactNode
}

/** The top of the page of a record: its title is a field, the “?” is by its kind. */
export function RecordHeader({
  title,
  titleLabel,
  onRename,
  beforeTitle,
  selectTitle,
  help,
  actions,
  ...back
}: RecordHeaderProps) {
  return (
    <header className="pane-header">
      <div>
        <BackNav {...back} help={help} />
        <div className="record-title">
          {beforeTitle}
          <TitleInput
            value={title}
            aria-label={titleLabel}
            selectOnMount={selectTitle}
            onChange={onRename}
          />
        </div>
      </div>
      <div className="pane-actions">{actions}</div>
    </header>
  )
}

function BackNav({
  kind,
  kindIcon,
  fallback = { kind: 'home' },
  crumbs = [],
  help,
}: BackProps & { help?: PageHelpId }) {
  const { open, back, previous } = useApp()
  const parents = crumbs.filter((crumb) => crumb != null)
  return (
    <div className="pane-back-nav">
      <button type="button" className="pane-back" onClick={() => back(fallback)}>
        <span className="pane-back-arrow" aria-hidden>
          ←
        </span>
        <span className="pane-back-text">
          <span className="pane-back-hint">{tr('Back to')}</span>
          <span className="pane-back-label one-line">{navTitle(previous ?? fallback)}</span>
        </span>
      </button>

      {kind || help || parents.length > 0 ? (
        <div className="pane-context">
          {kind ? (
            <p className="pane-kind">
              {kindIcon}
              <span>{kind}</span>
            </p>
          ) : null}
          {help ? <PageHelp page={help} /> : null}
          {parents.length > 0 ? (
            <nav className="pane-crumbs" aria-label={tr('Breadcrumb')}>
              {parents.map((crumb, i) => (
                <span key={i} className="pane-crumb-wrap">
                  {i > 0 ? (
                    <span className="pane-crumb-sep" aria-hidden>
                      /
                    </span>
                  ) : null}
                  <button type="button" className="pane-crumb one-line" onClick={() => open(crumb.page)}>
                    {crumb.label}
                  </button>
                </span>
              ))}
            </nav>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
