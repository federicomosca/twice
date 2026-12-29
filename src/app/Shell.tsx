import { useCallback, useEffect, useMemo, useState } from 'react'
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
import { shouldAskForKnowledge } from '../db/knowledge'
import { rollDailyNoteIfNeeded } from '../db/notes'
import { getOrCreateTodayProgress } from '../db/progress'
import { listTree, listUnassignedTreeProjects } from '../db/projects'
import { getTopic, topicClosed } from '../db/topics'
import type { NavSelection } from '../db/types'
import { useNarrowWindow } from '../hooks/useNarrowWindow'
import { usePref } from '../hooks/usePref'
import type { useUpdateAvailable } from '../hooks/useUpdateAvailable'
import { openOnCreatePref, sidebarCollapsedPref } from '../lib/appPrefs'
import { resolveRunningAppVersion } from '../lib/changelogNotes'
import { tr } from '../lib/i18n/tr'
import { rememberPage, startPage as readStartPage } from '../lib/startPage'
import {
  buildWhatsNewPayload,
  saveLastSeenWhatsNewVersion,
  type WhatsNewPayload,
} from '../lib/whatsNewPrefs'
import { AppContext, type AppContextValue, type Deletion, type NewRecord } from './AppContext'
import { CreateRecordDialog } from './CreateRecordDialog'
import { Page } from './Page'
import { HelpFarewellPrompt, OfficeArrivalPrompt, UpdatePrompt } from './prompts'
import { useBackgroundWork } from './useBackgroundWork'
import { useNavigation } from './useNavigation'
import { useShortcuts } from './useShortcuts'
import type { Vault } from './useVault'

type Props = {
  startPage: NavSelection
  vault: Vault
  update: ReturnType<typeof useUpdateAvailable>
  flash: (message: string, path?: string) => void
}

/** An open vault: the sidebar, the page, and what any page can ask for. */
export function Shell({ startPage, vault, update, flash }: Props) {
  /** What changed in the app since the last time; it takes the place of the page. */
  const [whatsNew, setWhatsNew] = useState<WhatsNewPayload | null>(null)
  const closeWhatsNew = useCallback(
    () =>
      setWhatsNew((shown) => {
        if (shown) saveLastSeenWhatsNewVersion(shown.currentVersion)
        return null
      }),
    [],
  )
  useEffect(() => {
    void resolveRunningAppVersion().then((version) => setWhatsNew(buildWhatsNewPayload(version)))
  }, [])

  const { page, previous, open, replace, back, forward } = useNavigation(startPage, closeWhatsNew)
  useEffect(() => rememberPage(page), [page])

  const [tick, setTick] = useState(0)
  const refresh = useCallback(() => setTick((n) => n + 1), [])
  // Read again at each `refresh`.
  const tree = useMemo(() => listTree(), [tick])
  const unassignedProjects = useMemo(() => listUnassignedTreeProjects(), [tick])

  const [creating, setCreating] = useState<NewRecord | null>(null)
  const [deleting, setDeleting] = useState<Deletion | null>(null)
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [updateOpen, setUpdateOpen] = useState(false)
  /** The Topic whose piece of Knowledge is being asked for. */
  const [knowledgeAsk, setKnowledgeAsk] = useState<{ topicId: string; closing: boolean } | null>(null)
  useEffect(() => {
    topicClosed.notify = (topicId) => {
      if (shouldAskForKnowledge(topicId)) setKnowledgeAsk({ topicId, closing: true })
    }
  }, [])
  const knowledgeTopic = knowledgeAsk && getTopic(knowledgeAsk.topicId)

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
      const { rolled } = rollDailyNoteIfNeeded()
      refresh()
      open({ kind: 'notes' })
      if (rolled) flash(tr('New day — Daily Note rolled over'))
    },
    openTodayProgress: () => {
      const { report, created, prefilled } = getOrCreateTodayProgress()
      refresh()
      open({ kind: 'progress-report', id: report.id })
      flash(
        created
          ? prefilled
            ? tr('Created today’s Progress (carried forward from previous)')
            : tr('Created today’s Progress')
          : prefilled
            ? tr('Opened today’s Progress (filled from previous)')
            : tr('Opened today’s Progress'),
      )
    },
    tree,
    unassignedProjects,
    refresh,
    tick,
    vault,
    flash,
    create: setCreating,
    askDelete: setDeleting,
    askForKnowledge: (topicId) => setKnowledgeAsk({ topicId, closing: false }),
  }

  useBackgroundWork(tick, refresh)
  useShortcuts(app, { forward, toggleSwitcher: () => setSwitcherOpen((shown) => !shown) })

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
        <Sidebar
          rail={rail}
          onToggleCollapse={toggleSidebar}
          newVersion={update.available?.version}
          onNewVersion={() => setUpdateOpen(true)}
        />

        <main className="main">
          {whatsNew ? (
            <WhatsNewView payload={whatsNew} onDismiss={() => replace(readStartPage())} />
          ) : (
            <Page onUpdateCheck={update.reportFromSettings} />
          )}
        </main>

        <SaveErrorBanner
          onSaved={() => flash(tr('Changes saved'))}
          onExport={() => void vault.exportFile()}
        />
        <LiveCopyErrorBanner onOpen={() => open({ kind: 'vault-settings' })} />
        <VaultLock onError={flash} />

        {updateOpen ? <UpdatePrompt update={update} onClose={() => setUpdateOpen(false)} /> : null}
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
              replace(deleting.after)
              flash(deleting.done)
            }}
          />
        ) : null}
        <OfficeArrivalPrompt />
        <HelpFarewellPrompt />
        {creating ? (
          <CreateRecordDialog record={creating} onClose={() => setCreating(null)} />
        ) : null}
        {switcherOpen ? <QuickSwitcher onClose={() => setSwitcherOpen(false)} /> : null}
        {knowledgeTopic ? (
          <KnowledgeAddDialog
            key={knowledgeTopic.id}
            topic={knowledgeTopic}
            closing={knowledgeAsk.closing}
            onClose={() => setKnowledgeAsk(null)}
            onAdded={refresh}
          />
        ) : null}
      </div>
    </AppContext.Provider>
  )
}
