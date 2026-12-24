import type { ReactNode } from 'react'
import { tr } from '../lib/i18n/tr'
import type { PageHelpId } from '../lib/pageHelp'
import { PageHelp } from './PageHelp'

export type PaneCrumb = {
  label: string
  onClick?: () => void
}

type Props = {
  /** Entity kind shown in the header, e.g. Tema / Project / Item. Omit when the title says it. */
  kind?: string
  kindIcon?: ReactNode
  /** Destination name for the back control (omit with onBack to hide) */
  backLabel?: string
  onBack?: () => void
  /** Parent path above the title (Account › Project …) */
  crumbs?: PaneCrumb[]
  /** Shows the “?” of this page next to the kind label. */
  help?: PageHelpId
}

/**
 * Large back control + kind label + optional breadcrumb so nested
 * panes (Tema, Item, Project) are easy to place in the hierarchy.
 */
export function PaneBackNav({
  kind,
  kindIcon,
  backLabel,
  onBack,
  crumbs = [],
  help,
}: Props) {
  const showBack = Boolean(onBack && backLabel)
  return (
    <div className="pane-back-nav">
      {showBack ? (
        <button type="button" className="pane-back" onClick={onBack}>
          <span className="pane-back-arrow" aria-hidden>
            ←
          </span>
          <span className="pane-back-text">
            <span className="pane-back-hint">{tr('Back to')}</span>
            <span className="pane-back-label">{backLabel}</span>
          </span>
        </button>
      ) : null}

      {kind || help || crumbs.length > 0 ? (
        <div className="pane-context">
          {kind ? (
            <p className="pane-kind">
              {kindIcon}
              <span>{kind}</span>
            </p>
          ) : null}
          {help ? <PageHelp page={help} /> : null}
          {crumbs.length > 0 ? (
            <nav className="pane-crumbs" aria-label={tr('Breadcrumb')}>
              {crumbs.map((crumb, i) => (
                <span key={`${crumb.label}-${i}`} className="pane-crumb-wrap">
                  {i > 0 ? (
                    <span className="pane-crumb-sep" aria-hidden>
                      /
                    </span>
                  ) : null}
                  {crumb.onClick ? (
                    <button
                      type="button"
                      className="pane-crumb"
                      onClick={crumb.onClick}
                    >
                      {crumb.label}
                    </button>
                  ) : (
                    <span className="pane-crumb current">{crumb.label}</span>
                  )}
                </span>
              ))}
            </nav>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
