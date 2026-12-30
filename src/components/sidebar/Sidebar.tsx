import type { ReactNode } from 'react'
import { useApp } from '../../app/AppContext'
import type { NavSelection } from '../../db/types'
import { projectsViewPref } from '../../lib/appPrefs'
import { tr } from '../../lib/i18n/tr'
import { BrandMark } from '../common/BrandMark'
import {
  IconBook,
  IconCalendar,
  IconDocument,
  IconPenLine,
  IconPickup,
  IconPipeline,
  IconPortfolio,
  IconPropertiesEditor,
  IconProgress,
  IconSettings,
  IconSidebarToggle,
  IconTimeline,
  IconUpdateAvailable,
  IconVaultSettings,
} from '../common/KindIcons'
import { LiveCopyIndicator } from './LiveCopyIndicator'
import { ProjectTree } from './ProjectTree'
import { ShellTimer } from './ShellTimer'
import { SidebarVault } from './SidebarVault'

type Props = {
  /** Icons only: the narrow sidebar. */
  rail: boolean
  onToggleCollapse: () => void
  /** Shows a badge that offers this version. */
  newVersion: string | null
  onNewVersion: () => void
}

export function Sidebar({ rail, onToggleCollapse, newVersion, onNewVersion }: Props) {
  const { page, open, openNotes, openTodayProgress } = useApp()

  /** A button lit while one of `kinds` is on screen. The large ones show their name. */
  const navButton = (
    className: 'nav-icon-btn' | 'side-icon-btn',
    label: string,
    icon: ReactNode,
    kinds: NavSelection['kind'][],
    onClick: () => void,
  ) => {
    const named = className === 'side-icon-btn' && !rail
    return (
      <button
        type="button"
        className={`${className} ${kinds.includes(page.kind) ? 'active' : ''}`.trim()}
        onClick={onClick}
        title={named ? undefined : label}
        aria-label={label}
      >
        {icon}
        {named ? <span className="side-icon-name one-line">{label}</span> : null}
      </button>
    )
  }
  const small = navButton.bind(null, 'nav-icon-btn')
  const large = navButton.bind(null, 'side-icon-btn')

  return (
    <aside className={`sidebar${rail ? ' rail' : ''}`}>
      <div className="brand">
        <div className="brand-leading">
          <button
            type="button"
            className={`ghost brand-home ${page.kind === 'home' ? 'active' : ''}`}
            onClick={() => open({ kind: 'home' })}
            title={tr('TWICE — cut once')}
            aria-label={tr('Today')}
          >
            <BrandMark />
          </button>
          {rail ? null : (
            <button
              type="button"
              className="nav-icon-btn"
              onClick={onToggleCollapse}
              title={tr('Collapse sidebar')}
              aria-label={tr('Collapse sidebar')}
              aria-expanded
            >
              <IconSidebarToggle />
            </button>
          )}
        </div>
        <div className="brand-nav">
          {newVersion ? (
            <button
              type="button"
              className="nav-icon-btn update-available-btn"
              onClick={onNewVersion}
              title={tr('Update available: v{0}', newVersion)}
              aria-label={tr('Update available: version {0}', newVersion)}
            >
              <IconUpdateAvailable />
            </button>
          ) : null}
          {small(tr('Properties Editor'), <IconPropertiesEditor />, ['properties-editor'], () =>
            open({ kind: 'properties-editor' }),
          )}
          {small(tr('Vault settings'), <IconVaultSettings />, ['vault-settings'], () =>
            open({ kind: 'vault-settings' }),
          )}
          {small(tr('Settings'), <IconSettings />, ['settings'], () => open({ kind: 'settings' }))}
        </div>
      </div>

      <SidebarVault rail={rail} />

      <div className="sidebar-timer">
        <ShellTimer variant="row" />
      </div>

      <div className="sidebar-nav-grid" role="navigation" aria-label={tr('Primary')}>
        {large(tr('Time'), <IconTimeline />, ['timeline'], () => open({ kind: 'timeline' }))}
        {large(tr('Pipeline'), <IconPipeline />, ['pipeline'], () => open({ kind: 'pipeline' }))}
        {large(tr('Calendar'), <IconCalendar />, ['calendar'], () => open({ kind: 'calendar' }))}
        {large(tr('Books'), <IconBook />, ['books', 'manuals', 'book', 'book-page'], () => open({ kind: 'books' }))}
        {large(tr('Progress'), <IconProgress />, ['progress', 'progress-report'], openTodayProgress)}
        {large(tr('Notes'), <IconPenLine />, ['notes', 'note'], openNotes)}
        {large(tr('Documents'), <IconDocument />, ['documents'], () =>
          open({ kind: 'documents' }),
        )}
        {large(tr('Portfolio'), <IconPortfolio />, ['projects', 'accounts'], () =>
          open({ kind: projectsViewPref.load() }),
        )}
        {large(tr('Pickup'), <IconPickup />, ['pickup'], () => open({ kind: 'pickup' }))}
      </div>

      <ProjectTree />
      <LiveCopyIndicator onOpen={() => open({ kind: 'vault-settings' })} />
    </aside>
  )
}
