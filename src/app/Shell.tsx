import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ConfirmDialog } from '../components/dialogs/ConfirmDialog'
import { IconSidebarToggle } from '../components/common/KindIcons'
import { LiveCopyErrorBanner } from '../components/sidebar/LiveCopyIndicator'
import { KnowledgeAddDialog } from '../components/knowledge/KnowledgeAddDialog'
import { QuickSwitcher } from '../components/dialogs/QuickSwitcher'
import { SaveErrorBanner } from '../components/shell/SaveErrorBanner'
import { ShellTimer } from '../components/sidebar/ShellTimer'
import { Sidebar } from '../components/sidebar/Sidebar'
import { VaultLock } from '../components/shell/VaultLock'
import { WhatsNewView } from '../components/overview/WhatsNewView'
import { openTodayNote } from '../db/notes'
import { startTodayProgress } from '../db/progress'
import { getTopic } from '../db/topics'
import { readTree } from '../db/tree'
import type { NavSelection } from '../db/types'
import { useNarrowWindow } from '../hooks/useNarrowWindow'
import { usePref } from '../hooks/usePref'
import { openOnCreatePref, sidebarCollapsedPref } from '../lib/appPrefs'
import { tr } from '../lib/i18n/tr'
import { navKey } from '../lib/navLabel'
import { loadNews, markNewsSeen, type News } from '../lib/releases'
import { rememberPage, startPage as readStartPage } from '../lib/startPage'
import { AppContext, type AppContextValue, type Deletion, type NewRecord } from './AppContext'
import { CreateRecordDialog } from './CreateRecordDialog'
import { Page } from './Page'
import { HelpFarewellPrompt, OfficeArrivalPrompt, UpdatePrompt } from './prompts'
import { useBackgroundWork } from './useBackgroundWork'
import { useNavigation } from './useNavigation'
import { useRefresh } from './useRefresh'
import { useShortcuts } from './useShortcuts'
import type { Vault } from './useVault'

type Props = {
  startPage: NavSelection
  vault: Vault
  /** A version of the app that can be installed. */
  newVersion: string | null
  onUpdateCheck: (newVersion: string | null) => void
  flash: (message: string, path?: string) => void
}

/** An open vault: the sidebar, the page, and what any page can ask for. */
export function Shell({ startPage, vault, newVersion, onUpdateCheck, flash }: Props) {
  /** What changed in the app since the last time; it takes the place of the page. */
  const [news, setNews] = useState<News | null>(null)
  const closeNews = useCallback(
    () =>
      setNews((shown) => {
        if (shown) markNewsSeen()
        return null
      }),
    [],
  )
  useEffect(() => {
    void loadNews().then(setNews)
  }, [])

  const { page, previous, open, openAlone, replace, back, stepBack, stepForward } = useNavigation(startPage, closeNews)
  useEffect(() => rememberPage(page), [page])

  // Every page opens from its top: the element that scrolls stays the same. The
  // areas of a Knowledge are one page, which scrolls to each by itself.
  const main = useRef<HTMLElement>(null)
  const onScreen = news ? 'news' : navKey(page)
  useLayoutEffect(() => {
    main.current?.scrollTo({ top: 0, behavior: 'instant' })
  }, [onScreen])

  const { tick, refresh, typing, endTyping } = useRefresh()
  const tree = useMemo(() => {
    void tick
    return readTree()
  }, [tick])

  const [creating, setCreating] = useState<NewRecord | null>(null)
  const [deleting, setDeleting] = useState<Deletion | null>(null)
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [updateOpen, setUpdateOpen] = useState(false)
  /** The closed Topic whose piece of Knowledge is being asked for. */
  const [knowledgeAsk, setKnowledgeAsk] = useState<string | null>(null)
  const knowledgeTopic = knowledgeAsk && getTopic(knowledgeAsk)

  const app: AppContextValue = {
    page,
    open,
    replace,
    back,
    previous,
    openCreated: (created) => {
      if (openOnCreatePref.load()) open(created)
    },
    openNotes: () => {
      const { newDay } = openTodayNote()
      refresh()
      openAlone({ kind: 'notes' })
      if (newDay) flash(tr('New day — Daily Note rolled over'))
    },
    openTodayProgress: () => {
      const { id, created, copied } = startTodayProgress()
      refresh()
      openAlone({ kind: 'progress-report', id })
      flash(
        copied
          ? tr('Created today’s Progress (carried forward from previous)')
          : created
            ? tr('Created today’s Progress')
            : tr('Opened today’s Progress'),
      )
    },
    tree,
    refresh,
    typing,
    tick,
    vault,
    flash,
    create: setCreating,
    askDelete: setDeleting,
    askForKnowledge: setKnowledgeAsk,
  }

  /** For what is outside the page: a page opened there was not opened from the current one. */
  const outside: AppContextValue = { ...app, open: openAlone }

  useBackgroundWork(tick, refresh, flash)
  useShortcuts(outside, { stepBack, stepForward, toggleSwitcher: () => setSwitcherOpen((shown) => !shown) })

  // Icons only when the window is narrow or the user collapsed the sidebar. In a
  // narrow window the full one opens over the page, until another page opens.
  const narrow = useNarrowWindow()
  const [collapsed, setCollapsed] = usePref(sidebarCollapsedPref)
  const [flyoutOn, setFlyoutOn] = useState<NavSelection | null>(null)
  const flyout = narrow && flyoutOn === page
  const rail = (narrow || collapsed) && !flyout
  const toggleSidebar = () => {
    if (narrow) setFlyoutOn(flyout ? null : page)
    else setCollapsed(!collapsed)
  }

  return (
    <AppContext.Provider value={app}>
      <div
        className={`app-shell${narrow || collapsed ? ' sidebar-rail' : ''}${flyout ? ' sidebar-flyout' : ''}`}
        onBlur={endTyping}
      >
        {flyout ? (
          <div
            className="sidebar-backdrop"
            role="presentation"
            onClick={() => setFlyoutOn(null)}
          />
        ) : null}
        {rail ? (
          <>
            <button
              type="button"
              className="nav-icon-btn sidebar-reopen"
              onClick={toggleSidebar}
              title={tr('Expand sidebar')}
              aria-label={tr('Expand sidebar')}
              aria-expanded={false}
            >
              <IconSidebarToggle expand />
            </button>
            <div className="shell-timer-pill-wrap">
              <ShellTimer variant="pill" />
            </div>
          </>
        ) : null}
        <AppContext.Provider value={outside}>
          <Sidebar
            rail={rail}
            onToggleCollapse={toggleSidebar}
            newVersion={newVersion}
            onNewVersion={() => setUpdateOpen(true)}
          />
          {switcherOpen ? <QuickSwitcher onClose={() => setSwitcherOpen(false)} /> : null}
        </AppContext.Provider>

        <main className="main" ref={main}>
          {news ? (
            <WhatsNewView news={news} onDismiss={() => replace(readStartPage())} />
          ) : (
            <Page onUpdateCheck={onUpdateCheck} />
          )}
        </main>

        <SaveErrorBanner
          onSaved={() => flash(tr('Changes saved'))}
          onExport={() => void vault.exportFile()}
        />
        <LiveCopyErrorBanner onOpen={() => open({ kind: 'vault-settings' })} />
        <VaultLock onError={flash} />

        {updateOpen && newVersion ? (
          <UpdatePrompt version={newVersion} onClose={() => setUpdateOpen(false)} />
        ) : null}
        {deleting ? (
          <ConfirmDialog
            title={deleting.title}
            message={deleting.message}
            confirmLabel={tr('Delete')}
            onCancel={() => setDeleting(null)}
            onConfirm={() => {
              deleting.run()
              setDeleting(null)
              refresh()
              if (deleting.after) replace(deleting.after)
              if (deleting.done) flash(deleting.done)
            }}
          />
        ) : null}
        <OfficeArrivalPrompt />
        <HelpFarewellPrompt />
        {creating ? (
          <CreateRecordDialog record={creating} onClose={() => setCreating(null)} />
        ) : null}
        {knowledgeTopic ? (
          <KnowledgeAddDialog
            key={knowledgeTopic.id}
            topic={knowledgeTopic}
            onClose={() => setKnowledgeAsk(null)}
            onAdded={refresh}
          />
        ) : null}
      </div>
    </AppContext.Provider>
  )
}
