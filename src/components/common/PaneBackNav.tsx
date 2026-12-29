import type { ReactNode } from 'react'
import { useApp } from '../../app/AppContext'
import type { NavSelection } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { navTitle } from '../../lib/navLabel'
import type { PageHelpId } from '../../lib/pageHelp'
import { PageHelp } from './PageHelp'

type PaneCrumb = { label: string; page: NavSelection }

type Props = {
  /** Entity kind shown in the header, e.g. Topic / Project / Item. Omit when the title says it. */
  kind?: string
  kindIcon?: ReactNode
  /** Where Back goes when this is the first page opened. */
  fallback?: NavSelection
  /** Parent path above the title (Account › Project …) */
  crumbs?: PaneCrumb[]
  /** Shows the “?” of this page next to the kind label. */
  help?: PageHelpId
}

/**
 * Large back control + kind label + optional breadcrumb so nested
 * panes (Topic, Item, Project) are easy to place in the hierarchy.
 */
export function PaneBackNav({
  kind,
  kindIcon,
  fallback = { kind: 'home' },
  crumbs = [],
  help,
}: Props) {
  const { open, back, previous } = useApp()
  return (
    <div className="pane-back-nav">
      <button type="button" className="pane-back" onClick={() => back(fallback)}>
        <span className="pane-back-arrow" aria-hidden>
          ←
        </span>
        <span className="pane-back-text">
          <span className="pane-back-hint">{tr('Back to')}</span>
          <span className="pane-back-label">{navTitle(previous ?? fallback)}</span>
        </span>
      </button>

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
                                    <button
                    type="button"
                    className="pane-crumb"
                    onClick={() => open(crumb.page)}
                  >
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
