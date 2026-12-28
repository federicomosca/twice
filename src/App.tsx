import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { salTitle } from './lib/salTitle'
import { CloseBehaviorDialog } from './components/CloseBehaviorDialog'
import { ConfirmDialog } from './components/ConfirmDialog'
import { CreateDialog, type CreateParent } from './components/CreateDialog'
import {
  CreateWorkspaceDialog,
} from './components/CreateWorkspaceDialog'
import { DeleteWorkspaceDialog } from './components/DeleteWorkspaceDialog'
import { ImportExportDialog } from './components/ImportExportDialog'
import { runBackupIfDue } from './db/autoBackup'
import { refreshDashboard, stopDashboard } from './db/dashboard'
import { startLiveCopy } from './db/liveCopy'
import { ItemEditor } from './components/ItemEditor'
import { AccountView } from './components/AccountView'
import { TemaView } from './components/TemaView'
import { CalendarView } from './components/CalendarView'
import { OfficeArrivalDialog } from './components/OfficeArrivalDialog'
import { LessonEditorView, LessonsListView } from './components/LessonsView'
import { DailyNotesView, NoteEditorView } from './components/NotesView'
import { PipelineView } from './components/PipelineView'
import { NewProjectView } from './components/NewProjectView'
import { ProjectView } from './components/ProjectView'
import { AccountsListView } from './components/AccountsView'
import { DocumentsView } from './components/DocumentsView'
import { ManualAddDialog } from './components/ManualAddDialog'
import { ManualView } from './components/ManualView'
import { shouldAskForManual } from './db/manual'
import { ArchiveView } from './components/ArchiveView'
import { ProjectsListView } from './components/ProjectsView'
import { QuickSwitcher } from './components/QuickSwitcher'
import { SalEditorView, SalListView } from './components/SalView'
import { SchematicView } from './components/SchematicView'
import { SettingsView } from './components/SettingsView'
import { HomeView } from './components/HomeView'
import { UpdatesView } from './components/UpdatesView'
import { WorkspacesView } from './components/WorkspacesView'
import { WorkspaceSettingsView } from './components/WorkspaceSettingsView'
import { PropertiesEditorView } from './components/PropertiesEditorView'
import {
  parseWorkspaceEntityConfig,
  serializeWorkspaceEntityConfig,
  type WorkspaceEntityConfig,
} from './lib/workspaceEntityConfig'
import { loadLastPage, saveLastPage } from './lib/lastPagePref'
import { loadProjectsView, saveProjectsView, type ProjectsView } from './lib/projectsViewPref'
import { Sidebar } from './components/Sidebar'
import { WhatsNewView } from './components/WhatsNewView'
import { WelcomeView } from './components/WelcomeView'
import { TimelineView } from './components/TimelineView'
import {
  isWorkspaceEncrypted,
  loadDatabaseFromImportText,
  openDatabase,
  type OpenDatabaseResult,
  startFirstVault,
  switchDatabaseWorkspace,
  unlockVaultWithPassword,
  verifyWorkspacePassword,
  wipeWorkspaceVault,
} from './db/client'
import {
  isDesktopApp,
  revealInFolder,
  saveExportFile,
} from './db/desktopStore'
import {
  createWorkspace,
  deleteWorkspace,
  getActiveWorkspace,
  getActiveWorkspaceId,
  listWorkspaces,
  loadWorkspaceRegistry,
  renameWorkspace,
  saveWorkspaceRegistry,
  setActiveWorkspaceId,
  type WorkspaceMeta,
} from './lib/workspaces'
import { VaultUnreadableError } from './lib/vaultErrors'
import { appendCrashLog } from './lib/crashLog'
import { applyStoredOpenAtLogin } from './lib/openAtLogin'
import { looksLikeEncryptedVault } from './lib/vaultCrypto'
import { resolveRunningAppVersion } from './lib/changelogNotes'
import {
  buildWhatsNewPayload,
  saveLastSeenWhatsNewVersion,
  type WhatsNewPayload,
} from './lib/whatsNewPrefs'
import { useCloseBehavior } from './hooks/useCloseBehavior'
import { useUpdateAvailable } from './hooks/useUpdateAvailable'
import { loadCloseBehaviorPref } from './lib/closeBehaviorPref'
import {
  isHelpFarewellDue,
  markHelpFarewellShown,
  PAGE_HELP_CLOSED_EVENT,
  pageHelpPref,
} from './lib/pageHelp'
import {
  clearDesktopCloseAsk,
  CLOSE_REQUESTED_EVENT,
  hideMainToTray,
  quitDesktopApp,
  syncDesktopCloseBehavior,
} from './lib/closeToTray'
import { loadOpenOnCreatePref } from './lib/openOnCreatePref'
import {
  downloadJsonFile,
  exportWorkspaceDumpAsync,
} from './db/exportJson'
import { PasswordDialog } from './components/PasswordDialog'
import { VaultLock } from './components/VaultLock'
import { logActivity } from './db/timeAndActivity'
import { startIdleTrackingNudge } from './lib/idleTrackingNudge'
import { useIdleTaskbarFlash } from './hooks/useIdleTaskbarFlash'
import { useIdleFlashMinutes } from './hooks/useIdleFlashMinutes'
import {
  setTimerTaskbarOverlay,
  syncTimerTaskbarOverlay,
} from './lib/timerOverlay'
import {
  countAccountChildren,
  countProjectChildren,
  countTemaChildren,
  createAccount,
  createItem,
  createLesson,
  createNote,
  createProject,
  createTema,
  DEFAULT_WORKSPACE_SETTINGS,
  deleteAccount,
  deleteItem,
  createBook,
  deleteBook,
  deleteLesson,
  listBooks,
  renameBook,
  setBookColor,
  deleteNote,
  deleteProject,
  deleteSal,
  deleteTema,
  migrateLeftoverSalProjects,
  getAccount,
  getItem,
  getLesson,
  getNote,
  getOrCreateTodaySal,
  getProject,
  getProjectConfig,
  updateProjectSectionFlags,
  getSal,
  getTema,
  getTodayOfficeDay,
  getWorkspaceSettings,
  listLessons,
  updateWorkspaceEntityConfig,
  isCalendarDailyNoteTitle,
  listPastDailyNotes,
  listTemiForProject,
  rollDailyNoteIfNeeded,
  saveTodayDailyNoteBody,
  listTree,
  listUnassignedTreeProjects,
  markItemAsLesson,
  copyNoteToLesson,
  addItemRelation,
  moveItem,
  setItemOrder,
  listArchivedProjects,
  listItemsForProject,
  moveProject,
  repairImportedAccounts,
  setProjectArchived,
  setProjectHot,
  updateAccount,
  updateItem,
  updateLesson,
  updateNote,
  updateProject,
  updateTema,
  updateWorkspaceSettings,
  upsertOfficeArrival,
  workspaceShowsAccountsNav,
  workspaceShowsTimeNav,
  topicClosed,
} from './db/queries'
import { defaultOfficeArrival, isWeekdayLocal } from './lib/officeArrival'
import { formatOfficeDuration } from './lib/officeHoursPref'
import {
  defaultPageSelection,
  loadDefaultPagePref,
  saveDefaultPagePref,
} from './lib/defaultPagePref'
import type {
  NavSelection,
  TemaStage,
  TreeAccount,
  TreeProject,
  WorkspaceSettings,
} from './db/types'
import { useI18n } from './hooks/useI18n'
import { useOfficeArrivalPrompt } from './hooks/useOfficeArrivalPrompt'
import { useWorkspaceMode } from './hooks/useWorkspaceMode'
import { sortItems, sortTemiInProject } from './lib/itemSort'
import {
  loadItemListSortPref,
  saveItemListSortPref,
  type ItemListSortPref,
} from './lib/itemListSortPref'
import {
  useAppShortcuts,
  type ShortcutCreate,
} from './hooks/useAppShortcuts'
import { useTheme } from './hooks/useTheme'
import { IconSidebarToggle } from './components/KindIcons'
import { SaveErrorBanner } from './components/SaveErrorBanner'
import { LiveCopyErrorBanner } from './components/LiveCopyIndicator'
import { ShellTimer } from './components/ShellTimer'
import { timerTarget } from './lib/timerTarget'
import { EntityLinksContext } from './lib/entityLinksContext'
import { buildHits, rankHits } from './lib/quickSearch'
import { readVaultSettings, type CopiedSettings } from './db/vaultSettings'
import { VaultErrorScreen } from './components/VaultErrorScreen'
import type { ItemStatus } from './db/types'
import { useBoolPref } from './hooks/useBoolPref'
import { useNarrowWindow } from './hooks/useNarrowWindow'
import { sidebarCollapsedPref } from './lib/sidebarCollapsedPref'
import { formatNoteTitleNow } from './lib/formatDate'
import { navKey, navTitle } from './lib/navLabel'
import { tr } from './lib/i18n/tr'
type DialogState = ShortcutCreate | null

/** How often the open app re-checks whether an automatic backup is due. */
const AUTO_BACKUP_CHECK_MS = 15 * 60 * 1000
const DASHBOARD_REFRESH_MS = 60 * 60 * 1000

type DeletePrompt = {
  kind: 'account' | 'project' | 'tema' | 'item' | 'note' | 'lesson' | 'sal'
  id: string
  title: string
  message: string
  after: NavSelection
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${tr(n === 1 ? one : many)}`
}

function resolveStartupSelection(
  rawSettings?: WorkspaceSettings,
): NavSelection {
  const settings = rawSettings
  let page = loadDefaultPagePref()
  if (page === 'last') {
    const last = loadLastPage(getActiveWorkspaceId())
    if (last && (!settings || selectionAllowedBySettings(last, settings))) {
      return last
    }
    page = 'schematic'
  }
  if (settings) {
    if (page === 'timeline' && !workspaceShowsTimeNav(settings)) {
      page = 'schematic'
    }
    if (page === 'pipeline' && !settings.nav_pipeline) page = 'schematic'
    if (page === 'lessons' && !settings.nav_learn) page = 'schematic'
    if (page === 'accounts' && !workspaceShowsAccountsNav(settings)) {
      page = 'schematic'
    }
    if (page === 'calendar' && !settings.nav_calendar) page = 'schematic'
  }
  return defaultPageSelection(page)
}

function selectionAllowedBySettings(
  sel: NavSelection,
  settings: WorkspaceSettings,
): boolean {
  if (sel.kind === 'timeline' || sel.kind === 'item') {
    /* item always ok; timeline needs time nav */
  }
  if (sel.kind === 'timeline') return workspaceShowsTimeNav(settings)
  if (sel.kind === 'pipeline') return settings.nav_pipeline
  if (sel.kind === 'lessons' || sel.kind === 'lesson') {
    return settings.nav_learn
  }
  if (sel.kind === 'accounts' || sel.kind === 'account') {
    return workspaceShowsAccountsNav(settings)
  }
  if (sel.kind === 'calendar') return settings.nav_calendar
  return true
}

/**
 * Update the vault registry, then open the vault id it returns. If the open
 * vault cannot be saved or the other one cannot be opened, the registry goes
 * back to match the vault that is still open.
 */
async function switchVault(
  updateRegistry: () => string,
): Promise<OpenDatabaseResult> {
  const before = loadWorkspaceRegistry()
  try {
    return await switchDatabaseWorkspace(updateRegistry(), {
      welcomeIfEmpty: false,
    })
  } catch (err) {
    saveWorkspaceRegistry(before)
    throw err
  }
}

async function createAndOpenVault(name: string): Promise<WorkspaceMeta> {
  await switchVault(() => createWorkspace(name).id)
  return getActiveWorkspace()
}

export default function App() {
  const [sidebarCollapsed, setSidebarCollapsed] = useBoolPref(sidebarCollapsedPref)
  const { t: tk } = useI18n()
  // Icons only when the window is narrow or the user collapsed the sidebar. In a
  // narrow window the full one opens over the page.
  const narrow = useNarrowWindow()
  const rail = narrow || sidebarCollapsed
  const { workspaceMode } = useWorkspaceMode()
  const { idleTaskbarFlash } = useIdleTaskbarFlash()
  const idleFlashMinutes = useIdleFlashMinutes()
  useEffect(() => {
    void applyStoredOpenAtLogin()
  }, [])
  // Stored vault settings; `workspaceSettings` below is what the app obeys
  // (with “core features only” every additional feature is off).
  const [rawWorkspaceSettings, setWorkspaceSettings] =
    useState<WorkspaceSettings>(() => ({ ...DEFAULT_WORKSPACE_SETTINGS }))
  const workspaceSettings = rawWorkspaceSettings
  const showTimeTrackingUi = workspaceSettings.show_time_tracking
  const showTimeNav = workspaceShowsTimeNav(workspaceSettings)
  const showAccountsNav = workspaceShowsAccountsNav(workspaceSettings)
  const [projectsView, setProjectsView] = useState(loadProjectsView)
  // The Topic whose piece of Knowledge is being asked for.
  const [manualAsk, setManualAsk] = useState<{ temaId: string; closing: boolean } | null>(null)
  useEffect(() => {
    topicClosed.notify = (temaId) => {
      if (shouldAskForManual(temaId)) setManualAsk({ temaId, closing: true })
    }
  }, [])
  const accountsEnabled = workspaceSettings.accounts_enabled
  const { officeArrivalPrompt } = useOfficeArrivalPrompt()
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [vaultUnreadable, setVaultUnreadable] = useState(false)
  const [locked, setLocked] = useState(false)
  const [unlockBusy, setUnlockBusy] = useState(false)
  const [unlockError, setUnlockError] = useState<string | null>(null)
  const [importPasswordOpen, setImportPasswordOpen] = useState(false)
  const [importPasswordBusy, setImportPasswordBusy] = useState(false)
  const [importPasswordError, setImportPasswordError] = useState<string | null>(
    null,
  )
  const [pendingImportText, setPendingImportText] = useState<string | null>(
    null,
  )
  const [tree, setTree] = useState<TreeAccount[]>([])
  const [unassignedProjects, setUnassignedProjects] = useState<TreeProject[]>(
    [],
  )
  const [selection, setSelection] = useState<NavSelection>(() =>
    resolveStartupSelection(),
  )
  // The overlay sidebar belongs to the page it was opened on: choosing closes it.
  const [flyoutOn, setFlyoutOn] = useState<NavSelection | null>(null)
  const flyout = narrow && flyoutOn === selection
  const toggleSidebar = () => {
    if (narrow) setFlyoutOn(flyout ? null : selection)
    else setSidebarCollapsed(!sidebarCollapsed)
  }
  const [dialog, setDialog] = useState<DialogState>(null)
  const [workspaceDialogOpen, setWorkspaceDialogOpen] = useState(false)
  const [renameWorkspaceId, setRenameWorkspaceId] = useState<string | null>(
    null,
  )
  const [deleteWorkspacePrompt, setDeleteWorkspacePrompt] = useState<{
    id: string
    name: string
    encrypted: boolean
  } | null>(null)
  const [deleteWorkspaceError, setDeleteWorkspaceError] = useState<
    string | null
  >(null)
  const [workspaces, setWorkspaces] = useState<WorkspaceMeta[]>(() =>
    listWorkspaces(),
  )
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState(() =>
    getActiveWorkspaceId(),
  )
  const [workspaceBusy, setWorkspaceBusy] = useState(false)
  const [deletePrompt, setDeletePrompt] = useState<DeletePrompt | null>(null)
  const [flash, setFlash] = useState<{
    message: string
    openPath?: string
  } | null>(null)
  const flashTimerRef = useRef<number | null>(null)
  const [tick, setTick] = useState(0)
  const [noteFocusBody, setNoteFocusBody] = useState(false)
  const [itemListSort, setItemListSort] = useState<ItemListSortPref>(
    loadItemListSortPref,
  )
  const [quickSwitcherOpen, setQuickSwitcherOpen] = useState(false)
  const [importExportOpen, setImportExportOpen] = useState(false)
  const [updatePromptOpen, setUpdatePromptOpen] = useState(false)
  const [updateError, setUpdateError] = useState<string | null>(null)
  /** Transient post-update notes — never pushed onto nav history. */
  const [whatsNew, setWhatsNew] = useState<WhatsNewPayload | null>(null)
  /** First launch: the welcome page is open and no vault is saved yet. */
  const [welcome, setWelcome] = useState(false)
  /** True on a first launch: there is no “What’s new” to show. */
  const firstLaunchRef = useRef(false)
  /** First open of the day: office arrival prompt (Calendar markers only). */
  const [officeArrivalOpen, setOfficeArrivalOpen] = useState(false)
  const officeArrivalSkippedRef = useRef(false)
  /** First window-close: ask tray vs quit (desktop). */
  const [closePromptOpen, setClosePromptOpen] = useState(false)
  const { setCloseBehavior } = useCloseBehavior()
  /** The last “?” was just closed: offer to turn them all off. */
  const [helpFarewellOpen, setHelpFarewellOpen] = useState(false)
  const [, setPageHelpOn] = useBoolPref(pageHelpPref)
  /** Length mirror so Back labels re-render; stack lives in the ref. */
  const [navHistoryLen, setNavHistoryLen] = useState(0)
  const navHistoryRef = useRef<NavSelection[]>([])
  /** Forward stack for Alt+Right after Alt+Left (cleared on fresh navigate). */
  const navForwardRef = useRef<NavSelection[]>([])
  const selectionRef = useRef<NavSelection>(selection)
  selectionRef.current = selection
  const importFileRef = useRef<HTMLInputElement>(null)
  const { theme, setTheme } = useTheme()
  const {
    available: availableUpdate,
    installing: updateInstalling,
    install: installAvailableUpdate,
    reportFromSettings,
  } = useUpdateAvailable(ready)

  const refresh = useCallback(() => {
    setTree(listTree())
    setUnassignedProjects(listUnassignedTreeProjects())
    try {
      setWorkspaceSettings(getWorkspaceSettings())
    } catch {
      /* db not ready */
    }
    setTick((t) => t + 1)
  }, [])

  const applyWorkspaceSettingsPatch = useCallback(
    (patch: Partial<WorkspaceSettings>) => {
      const next = updateWorkspaceSettings(patch)
      setWorkspaceSettings(next)
      setTick((t) => t + 1)
      const page = loadDefaultPagePref()
      if (page === 'timeline' && !workspaceShowsTimeNav(next)) {
        saveDefaultPagePref('schematic')
      }
      if (page === 'accounts' && !workspaceShowsAccountsNav(next)) {
        saveDefaultPagePref('schematic')
      }
      if (page === 'pipeline' && !next.nav_pipeline) {
        saveDefaultPagePref('schematic')
      }
      if (page === 'lessons' && !next.nav_learn) {
        saveDefaultPagePref('schematic')
      }
      if (page === 'calendar' && !next.nav_calendar) {
        saveDefaultPagePref('schematic')
      }
      if (
        !selectionAllowedBySettings(
          selectionRef.current,
          next,
        )
      ) {
        setSelection({ kind: 'schematic' })
        selectionRef.current = { kind: 'schematic' }
      }
    },
    [],
  )

  const reloadWorkspaceUi = useCallback(
    (workspaceId: string, nextNav?: NavSelection) => {
      setActiveWorkspaceIdState(workspaceId)
      setWorkspaces(listWorkspaces())
      navHistoryRef.current = []
      navForwardRef.current = []
      setNavHistoryLen(0)
      repairImportedAccounts()
      migrateLeftoverSalProjects()
      setTree(listTree())
      setUnassignedProjects(listUnassignedTreeProjects())
      let settings = DEFAULT_WORKSPACE_SETTINGS
      try {
        settings = getWorkspaceSettings()
      } catch {
        /* ignore */
      }
      setWorkspaceSettings(settings)
      const nav = nextNav ?? resolveStartupSelection(settings)
      selectionRef.current = nav
      setSelection(nav)
      setDialog(null)
      setDeletePrompt(null)
      setWorkspaceDialogOpen(false)
      setRenameWorkspaceId(null)
      setDeleteWorkspacePrompt(null)
      setDeleteWorkspaceError(null)
      setNoteFocusBody(false)
      setQuickSwitcherOpen(false)
      officeArrivalSkippedRef.current = false
      setOfficeArrivalOpen(false)
      setTick((t) => t + 1)
    },
    [],
  )

  const showFlash = useCallback((message: string, openPath?: string) => {
    if (flashTimerRef.current != null) {
      window.clearTimeout(flashTimerRef.current)
      flashTimerRef.current = null
    }
    setFlash({ message, openPath: openPath?.trim() || undefined })
    // Keep path+Open longer so the reveal control is usable.
    const ms = openPath?.trim() ? 8000 : 3200
    flashTimerRef.current = window.setTimeout(() => {
      setFlash(null)
      flashTimerRef.current = null
    }, ms)
  }, [])

  const applyEntityConfig = useCallback(
    (patch: Partial<WorkspaceEntityConfig>) => {
      try {
        updateWorkspaceEntityConfig(patch)
        setWorkspaceSettings(getWorkspaceSettings())
        refresh()
      } catch (err) {
        showFlash(
          err instanceof Error
            ? err.message
            : tr('Could not update entity config'),
        )
      }
    },
    [refresh, showFlash],
  )

  const handleSwitchWorkspace = useCallback(
    async (id: string) => {
      if (id === activeWorkspaceId || workspaceBusy) return
      setWorkspaceBusy(true)
      try {
        const result = await switchVault(() => setActiveWorkspaceId(id).activeId)
        if (result.locked) {
          setActiveWorkspaceIdState(id)
          setWorkspaces(listWorkspaces())
          setReady(false)
          setLocked(true)
          setUnlockError(null)
          return
        }
        // Stay on Workspaces / workspace settings when switching from those pages.
        const stayOnWorkspaces =
          selectionRef.current.kind === 'workspaces'
            ? ({ kind: 'workspaces' } as const)
            : selectionRef.current.kind === 'workspace-settings'
              ? ({ kind: 'workspace-settings' } as const)
              : selectionRef.current.kind === 'properties-editor'
                ? ({ kind: 'properties-editor' } as const)
                : undefined
        reloadWorkspaceUi(id, stayOnWorkspaces)
        setLocked(false)
        setReady(true)
        const name =
          listWorkspaces().find((w) => w.id === id)?.name ?? 'Vault'
        showFlash(tr('Switched to {0}', name))
      } catch (e) {
        const msg =
          e instanceof Error ? e.message : tr('Failed to switch vault')
        showFlash(msg)
        void appendCrashLog('ERROR', `switchWorkspace failed: ${msg}`)
      } finally {
        setWorkspaceBusy(false)
      }
    },
    [activeWorkspaceId, reloadWorkspaceUi, showFlash, workspaceBusy],
  )

  /** Settings taken from another vault. */
  const applyCopiedSettings = useCallback(
    (copy: CopiedSettings | null) => {
      if (!copy) return
      const config = parseWorkspaceEntityConfig(
        copy.settings.entity_config_json,
      )
      applyWorkspaceSettingsPatch({
        default_project_template_id: null,
        entity_config_json: serializeWorkspaceEntityConfig({
          ...config,
          core_only: false,
        }),
      })
    },
    [applyWorkspaceSettingsPatch],
  )

  const handleCreateWorkspace = useCallback(
    async (
      name: string,
      copy: CopiedSettings | null,
    ) => {
      if (workspaceBusy) return
      setWorkspaceDialogOpen(false)
      setWorkspaceBusy(true)
      try {
        const meta = await createAndOpenVault(name)
        applyCopiedSettings(copy)
        reloadWorkspaceUi(meta.id, { kind: 'workspace-settings' })
        showFlash(tr('Created vault “{0}”', meta.name))
      } catch (e) {
        const msg =
          e instanceof Error ? e.message : tr('Failed to create vault')
        showFlash(msg)
        void appendCrashLog('ERROR', `createWorkspace failed: ${msg}`)
      } finally {
        setWorkspaceBusy(false)
      }
    },
    [
      applyCopiedSettings,
      reloadWorkspaceUi,
      showFlash,
      workspaceBusy,
    ],
  )

  /** Choices of “create and import”, applied again over the imported file. */
  const pendingCreateRef = useRef<{
    copy: CopiedSettings | null
  } | null>(null)

const handleRenameWorkspace = useCallback(
    (id: string, name: string) => {
      if (workspaceBusy) return
      setRenameWorkspaceId(null)
      try {
        const meta = renameWorkspace(id, name)
        setWorkspaces(listWorkspaces())
        showFlash(tr('Renamed vault to “{0}”', meta.name))
      } catch (e) {
        const msg =
          e instanceof Error ? e.message : tr('Failed to rename vault')
        showFlash(msg)
        void appendCrashLog('ERROR', `renameWorkspace failed: ${msg}`)
      }
    },
    [showFlash, workspaceBusy],
  )

  const handleDeleteWorkspace = useCallback(
    async (id: string, password: string | null) => {
      if (workspaceBusy) return
      const prompt =
        deleteWorkspacePrompt?.id === id ? deleteWorkspacePrompt : null
      const target =
        listWorkspaces().find((w) => w.id === id) ??
        (prompt
          ? { id: prompt.id, name: prompt.name, createdAt: '' }
          : null)
      if (!target) {
        setDeleteWorkspacePrompt(null)
        setDeleteWorkspaceError(null)
        return
      }
      if (listWorkspaces().length <= 1) {
        setDeleteWorkspacePrompt(null)
        setDeleteWorkspaceError(null)
        showFlash(tr('Create another vault before deleting this one'))
        return
      }

      const encrypted = prompt?.encrypted ?? isWorkspaceEncrypted(id)
      setDeleteWorkspaceError(null)
      setWorkspaceBusy(true)
      try {
        if (encrypted) {
          if (!password) {
            setDeleteWorkspaceError(tr('Encryption password is required'))
            return
          }
          const ok = await verifyWorkspacePassword(id, password)
          if (!ok) {
            setDeleteWorkspaceError(tr('Wrong password'))
            return
          }
        }

        setDeleteWorkspacePrompt(null)
        const wasActive = id === activeWorkspaceId
        const stayOnWorkspaces =
          selectionRef.current.kind === 'workspaces'
            ? ({ kind: 'workspaces' } as const)
            : selectionRef.current.kind === 'workspace-settings'
              ? ({ kind: 'workspace-settings' } as const)
              : selectionRef.current.kind === 'properties-editor'
                ? ({ kind: 'properties-editor' } as const)
                : undefined
        if (wasActive) {
          // Switch away before wiping the active vault.
          const { workspaceId } = await switchVault(
            () => deleteWorkspace(id).nextActiveId,
          )
          await wipeWorkspaceVault(id)
          reloadWorkspaceUi(workspaceId, stayOnWorkspaces)
        } else {
          deleteWorkspace(id)
          await wipeWorkspaceVault(id)
          setWorkspaces(listWorkspaces())
        }
        // Its page would stay in the shared folder forever.
        const pageGone = await stopDashboard(id)
        showFlash(
          pageGone
            ? tr('Deleted vault “{0}”', target.name)
            : tr('Deleted vault “{0}”, but its team dashboard page could not be removed from the shared folder', target.name),
        )
      } catch (e) {
        const msg =
          e instanceof Error ? e.message : tr('Failed to delete vault')
        showFlash(msg)
        void appendCrashLog('ERROR', `deleteWorkspace failed: ${msg}`)
        // Registry may already have dropped the workspace — refresh UI.
        setWorkspaces(listWorkspaces())
        setActiveWorkspaceIdState(getActiveWorkspaceId())
      } finally {
        setWorkspaceBusy(false)
      }
    },
    [
      activeWorkspaceId,
      deleteWorkspacePrompt,
      reloadWorkspaceUi,
      showFlash,
      workspaceBusy,
    ],
  )

  /** Close What’s new without touching the Back stack; land on default page. */
  const dismissWhatsNew = useCallback((payload: WhatsNewPayload) => {
    saveLastSeenWhatsNewVersion(payload.currentVersion)
    setWhatsNew(null)
    const next = resolveStartupSelection()
    selectionRef.current = next
    setSelection(next)
  }, [])

  /** If What’s new is open, mark it seen and drop it (never push onto history). */
  const clearWhatsNewIfOpen = useCallback(() => {
    setWhatsNew((open) => {
      if (!open) return open
      saveLastSeenWhatsNewVersion(open.currentVersion)
      return null
    })
  }, [])

  /** Push current view, then open next (Obsidian-like history). */
  const navigate = useCallback(
    (next: NavSelection) => {
      clearWhatsNewIfOpen()
      const curr = selectionRef.current
      if (navKey(curr) === navKey(next)) return
      navHistoryRef.current = [...navHistoryRef.current, curr]
      navForwardRef.current = []
      setNavHistoryLen(navHistoryRef.current.length)
      selectionRef.current = next
      setSelection(next)
    },
    [clearWhatsNewIfOpen],
  )

  /** Change selection without pushing (delete-after, seed reset). */
  const replaceNav = useCallback(
    (next: NavSelection) => {
      clearWhatsNewIfOpen()
      navForwardRef.current = []
      selectionRef.current = next
      setSelection(next)
    },
    [clearWhatsNewIfOpen],
  )

  // Projects | Accounts: the same place in history, and the choice is kept.
  const switchProjectsView = (view: ProjectsView) => {
    saveProjectsView(view)
    setProjectsView(view)
    replaceNav({ kind: view })
  }

  /** Pop history; if empty, run hierarchical/default fallback. */
  const goBack = useCallback((fallback?: () => void) => {
    const stack = navHistoryRef.current
    if (stack.length === 0) {
      fallback?.()
      return
    }
    const prev = stack[stack.length - 1]!
    navHistoryRef.current = stack.slice(0, -1)
    navForwardRef.current = [...navForwardRef.current, selectionRef.current]
    setNavHistoryLen(navHistoryRef.current.length)
    selectionRef.current = prev
    setSelection(prev)
  }, [])

  /** Redo a view popped by goBack (Alt+Right). */
  const goForward = useCallback(() => {
    const stack = navForwardRef.current
    if (stack.length === 0) return
    const next = stack[stack.length - 1]!
    navForwardRef.current = stack.slice(0, -1)
    navHistoryRef.current = [...navHistoryRef.current, selectionRef.current]
    setNavHistoryLen(navHistoryRef.current.length)
    selectionRef.current = next
    setSelection(next)
  }, [])

  const historyBackLabel =
    navHistoryLen > 0
      ? navTitle(navHistoryRef.current[navHistoryLen - 1]!)
      : null

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const result = await openDatabase()
        if (cancelled) return
        if (result.locked) {
          setLocked(true)
          setReady(false)
          return
        }
        if (result.firstLaunch) {
          firstLaunchRef.current = true
          setWelcome(true)
          return
        }
        repairImportedAccounts()
        migrateLeftoverSalProjects()
        setTree(listTree())
        setUnassignedProjects(listUnassignedTreeProjects())
        const settings = getWorkspaceSettings()
        setWorkspaceSettings(settings)
        const start = resolveStartupSelection(settings)
        selectionRef.current = start
        setSelection(start)
        setLocked(false)
        setReady(true)
        syncTimerTaskbarOverlay()
      } catch (e) {
        const msg = e instanceof Error ? e.message : tr('Failed to load database')
        setVaultUnreadable(e instanceof VaultUnreadableError)
        setError(msg)
        void appendCrashLog('ERROR', `openDatabase failed: ${msg}`)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // After a successful update (or first launch of a new version), show What’s new.
  useEffect(() => {
    if (!ready) return
    let cancelled = false
    void (async () => {
      const version = await resolveRunningAppVersion()
      if (cancelled) return
      if (firstLaunchRef.current) {
        // First install: no "what changed" — the welcome page came instead.
        saveLastSeenWhatsNewVersion(version)
        return
      }
      const payload = buildWhatsNewPayload(version)
      if (!cancelled && payload) setWhatsNew(payload)
    })()
    return () => {
      cancelled = true
    }
  }, [ready])

  // Automatic vault backup: check at start-up, then while the app stays open.
  useEffect(() => {
    if (!ready || locked || !isDesktopApp()) return
    void runBackupIfDue()
    const id = window.setInterval(
      () => void runBackupIfDue(),
      AUTO_BACKUP_CHECK_MS,
    )
    return () => window.clearInterval(id)
  }, [ready, locked, activeWorkspaceId])

  // Live copy: catch up on open; later changes are copied as they are saved.
  useEffect(() => {
    if (!ready || locked) return
    void startLiveCopy()
  }, [ready, locked, activeWorkspaceId])

  // Team dashboard: catch up on open, then keep its time fresh while open.
  useEffect(() => {
    if (!ready || locked || !isDesktopApp()) return
    void refreshDashboard()
    const id = window.setInterval(
      () => void refreshDashboard(),
      DASHBOARD_REFRESH_MS,
    )
    return () => window.clearInterval(id)
  }, [ready, locked, activeWorkspaceId])

  // Remember the last page of this vault for “Open at start: Last page”.
  useEffect(() => {
    if (!ready || locked) return
    saveLastPage(activeWorkspaceId, selection)
  }, [selection, ready, locked, activeWorkspaceId])

  // Idle nudge: the time set in Settings without an active timer → taskbar flashes 5× (no toast).
  useEffect(() => {
    if (!ready || locked || !showTimeTrackingUi || !idleTaskbarFlash) return
    return startIdleTrackingNudge({ idleMs: idleFlashMinutes * 60 * 1000 })
  }, [ready, locked, showTimeTrackingUi, idleTaskbarFlash, idleFlashMinutes])

  // Leave disabled pages / clear tray overlay when workspace settings change.
  useEffect(() => {
    if (showTimeTrackingUi) {
      syncTimerTaskbarOverlay()
    } else {
      setTimerTaskbarOverlay('none')
    }
    if (!selectionAllowedBySettings(selectionRef.current, workspaceSettings)) {
      const next = resolveStartupSelection(workspaceSettings)
      selectionRef.current = next
      setSelection(next)
    }
  }, [showTimeTrackingUi, workspaceSettings])

  // First open of a local weekday: prompt for office arrival (markers only).
  // Settings can disable the prompt entirely (not only weekends).
  useEffect(() => {
    if (!ready || locked) return
    if (officeArrivalSkippedRef.current) return
    if (!officeArrivalPrompt) {
      setOfficeArrivalOpen(false)
      return
    }
    if (!isWeekdayLocal()) {
      setOfficeArrivalOpen(false)
      return
    }
    if (getTodayOfficeDay()) {
      setOfficeArrivalOpen(false)
      return
    }
    setOfficeArrivalOpen(true)
  }, [ready, locked, activeWorkspaceId, officeArrivalPrompt])

  // Desktop: first close asks tray vs quit; Rust emits CustomEvent when unset.
  useEffect(() => {
    if (!isDesktopApp()) return
    // Sync pref early (Settings may not be mounted yet).
    void syncDesktopCloseBehavior(loadCloseBehaviorPref())

    const onCloseRequested = () => {
      setClosePromptOpen(true)
    }
    window.addEventListener(CLOSE_REQUESTED_EVENT, onCloseRequested)
    return () => {
      window.removeEventListener(CLOSE_REQUESTED_EVENT, onCloseRequested)
    }
  }, [])

  useEffect(() => {
    let timer = 0
    const onClosed = () => {
      // Let a click that closed the help finish before the notice covers it.
      timer = window.setTimeout(() => {
        if (isHelpFarewellDue(workspaceSettings)) setHelpFarewellOpen(true)
      }, 250)
    }
    window.addEventListener(PAGE_HELP_CLOSED_EVENT, onClosed)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener(PAGE_HELP_CLOSED_EVENT, onClosed)
    }
  }, [workspaceSettings])

  const answerHelpFarewell = (turnOff: boolean) => {
    markHelpFarewellShown()
    if (turnOff) setPageHelpOn(false)
    setHelpFarewellOpen(false)
  }

  /** A drop of an Item on a Topic, or on Quick Items (`temaId` null). */
  const moveItemTo = (itemId: string, projectId: string, temaId: string | null) => {
    if (getItem(itemId)?.tema_id === temaId) return
    moveItem(itemId, projectId, temaId)
    refresh()
    showFlash(temaId ? tr('Item moved') : tr('Item moved to Quick Items'))
  }

  /** A drop of an Item on a status group of its Topic. */
  const setItemStatus = (itemId: string, status: ItemStatus) => {
    const item = getItem(itemId)
    if (!item || item.status === status) return
    logActivity('status_changed', itemId, `${item.status} → ${status}`)
    updateItem(itemId, { status })
    refresh()
  }

  /** A drop inside a status group: the list goes to manual order. */
  const reorderItems = (ids: string[]) => {
    setItemOrder(ids)
    const next: ItemListSortPref = { field: 'manual', dir: 'asc' }
    setItemListSort(next)
    saveItemListSortPref(next)
    refresh()
  }

  const selectedProjectId = useMemo(() => {
    if (selection.kind === 'project') return selection.id
    if (selection.kind === 'tema') return getTema(selection.id)?.project_id ?? null
    if (selection.kind === 'item') return getItem(selection.id)?.project_id ?? null
    return null
  }, [selection, tick])

  const projectBundle = useMemo(() => {
    if (!selectedProjectId) return null
    const project = getProject(selectedProjectId)
    if (!project) return null
    const account = project.account_id
      ? getAccount(project.account_id)
      : null
    const accountNode = project.account_id
      ? tree.find((a) => a.id === project.account_id)
      : null
    const projectNode =
      accountNode?.projects.find((p) => p.id === project.id) ??
      unassignedProjects.find((p) => p.id === project.id)
    const allTemi = listTemiForProject(project.id)
    // Archived projects are absent from the active tree — rebuild children.
    const temi =
      projectNode?.temi ??
      sortTemiInProject(
        allTemi.map((tema) => ({
          ...tema,
          items: sortItems(
            listItemsForProject(project.id).filter(
              (item) => item.tema_id === tema.id,
            ),
            () => tema.stage,
          ),
        })),
      )
    const looseItems =
      projectNode?.looseItems ??
      sortItems(
        listItemsForProject(project.id).filter((item) => item.tema_id == null),
      )
    return {
      project,
      account,
      temi,
      looseItems,
      allTemi,
    }
  }, [selectedProjectId, tree, unassignedProjects, tick])

  const selectedItem = selection.kind === 'item' ? getItem(selection.id) : null
  const selectedAccount = selection.kind === 'account' ? getAccount(selection.id) : null
  const selectedTema = selection.kind === 'tema' ? getTema(selection.id) : null

  const handleUnlock = useCallback(
    async (password: string) => {
      setUnlockBusy(true)
      setUnlockError(null)
      try {
        const result = await unlockVaultWithPassword(password)
        repairImportedAccounts()
        migrateLeftoverSalProjects()
        reloadWorkspaceUi(result.workspaceId)
        setLocked(false)
        setReady(true)
        showFlash(tr('Vault unlocked'))
      } catch (e) {
        setUnlockError(e instanceof Error ? e.message : tr('Unlock failed'))
      } finally {
        setUnlockBusy(false)
      }
    },
    [reloadWorkspaceUi, showFlash],
  )

  const startFromWelcome = useCallback(
    (withSampleData: boolean) => {
      startFirstVault(withSampleData)
      reloadWorkspaceUi(
        getActiveWorkspace().id,
        withSampleData ? undefined : { kind: 'new-project' },
      )
      setWelcome(false)
      setReady(true)
    },
    [reloadWorkspaceUi],
  )

  const exportVault = useCallback(() => {
    void (async () => {
      try {
        const { filename, content } = await exportWorkspaceDumpAsync()
        if (isDesktopApp()) {
          const path = await saveExportFile(filename, content)
          showFlash(tr('Exported {0}', filename), path)
        } else {
          downloadJsonFile(filename, content)
          showFlash(tr('Exported {0}', filename))
        }
      } catch (err) {
        showFlash(err instanceof Error ? err.message : tr('Export failed'))
      }
    })()
  }, [showFlash])

  const applyImportedVault = useCallback(
    (fileName: string, encrypted: boolean) => {
      const fix = repairImportedAccounts()
      const sal = migrateLeftoverSalProjects()
      const pending = pendingCreateRef.current
      if (pending) {
        applyCopiedSettings(pending.copy)
        pendingCreateRef.current = null
      }
      refresh()
      navHistoryRef.current = []
      navForwardRef.current = []
      setNavHistoryLen(0)
      replaceNav(
        pending ? { kind: 'workspace-settings' } : { kind: 'schematic' },
      )
      setWelcome(false)
      setReady(true)
      const bits = [
        isDesktopApp()
          ? tr('Imported {0} into AppData', fileName)
          : tr('Imported {0} (this browser only)', fileName),
      ]
      if (encrypted) bits.push(tr('encrypted'))
      if (fix.moved) {
        bits.push(`moved ${fix.moved} project(s) off Imported`)
      }
      if (sal.salsCreated) {
        bits.push(
          `migrated ${sal.salsCreated} Progress · removed ${sal.projectsRemoved} fake project(s)`,
        )
      }
      showFlash(bits.join(' · '))
    },
    [
      applyCopiedSettings,
      applyWorkspaceSettingsPatch,
      refresh,
      replaceNav,
      showFlash,
    ],
  )

  const importVaultFromText = useCallback(
    async (file: File) => {
      try {
        const text = await file.text()
        if (looksLikeEncryptedVault(text)) {
          setPendingImportText(text)
          setImportPasswordError(null)
          setImportPasswordOpen(true)
          return
        }
        const result = await loadDatabaseFromImportText(text)
        applyImportedVault(file.name, result.encrypted)
      } catch (err) {
        showFlash(
          err instanceof Error
            ? err.message
            : tr('Failed to import vault dump (.b64)'),
        )
      }
    },
    [applyImportedVault, showFlash],
  )

  const importEncryptedWithPassword = useCallback(
    async (password: string) => {
      if (!pendingImportText) return
      setImportPasswordBusy(true)
      setImportPasswordError(null)
      try {
        const result = await loadDatabaseFromImportText(
          pendingImportText,
          password,
        )
        setImportPasswordOpen(false)
        setPendingImportText(null)
        applyImportedVault('encrypted vault', result.encrypted)
      } catch (err) {
        setImportPasswordError(
          err instanceof Error ? err.message : tr('Import failed'),
        )
      } finally {
        setImportPasswordBusy(false)
      }
    },
    [applyImportedVault, pendingImportText],
  )

  const openImportPicker = useCallback(() => {
    importFileRef.current?.click()
  }, [])

  const handleCreateWorkspaceImport = useCallback(
    (
      name: string,
      copy: CopiedSettings | null,
    ) => {
      if (workspaceBusy) return
      pendingCreateRef.current = { copy }
      setWorkspaceDialogOpen(false)
      void (async () => {
        setWorkspaceBusy(true)
        try {
          const meta = await createAndOpenVault(name)
          applyCopiedSettings(copy)
          reloadWorkspaceUi(meta.id, { kind: 'workspace-settings' })
          showFlash(tr('Created vault “{0}” — pick a dump to import', meta.name))
          openImportPicker()
        } catch (e) {
          pendingCreateRef.current = null
          const msg =
            e instanceof Error ? e.message : tr('Failed to create vault')
          showFlash(msg)
          void appendCrashLog('ERROR', `createWorkspace import failed: ${msg}`)
        } finally {
          setWorkspaceBusy(false)
        }
      })()
    },
    [
      applyCopiedSettings,
      openImportPicker,
      reloadWorkspaceUi,
      showFlash,
      workspaceBusy,
    ],
  )

  const openTodaySal = useCallback(() => {
    const { sal, created, prefilled } = getOrCreateTodaySal()
    refresh()
    navigate({ kind: 'sal', id: sal.id })
    showFlash(
      created
        ? prefilled
          ? tr('Created today’s Progress (carried forward from previous)')
          : tr('Created today’s Progress')
        : prefilled
          ? tr('Opened today’s Progress (filled from previous)')
          : tr('Opened today’s Progress'),
    )
  }, [navigate, refresh, showFlash])

  const openNotes = useCallback(() => {
    const { rolled } = rollDailyNoteIfNeeded()
    refresh()
    navigate({ kind: 'notes' })
    if (rolled) showFlash(tr('New day — Daily Note rolled over'))
  }, [navigate, refresh, showFlash])

  useEffect(() => {
    if (!ready) return
    rollDailyNoteIfNeeded()
    refresh()
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        const { rolled } = rollDailyNoteIfNeeded()
        if (rolled) refresh()
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])

  // Today’s Daily Note always opens on the Notes page (not the note editor).
  useEffect(() => {
    if (!ready || selection.kind !== 'note') return
    const note = getNote(selection.id)
    if (!note || note.kind !== 'daily') return
    const today = rollDailyNoteIfNeeded().note
    if (note.id === today.id) replaceNav({ kind: 'notes' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, selection])

  useAppShortcuts({
    enabled: ready && !error,
    selection,
    dialogOpen:
      dialog != null ||
      deletePrompt != null ||
      quickSwitcherOpen ||
      importExportOpen,
    onCreate: (action) => {
      if (action.type === 'account' && !accountsEnabled) {
        showFlash(tr('Accounts are disabled for this vault'))
        return
      }
      setDialog(action)
    },
    onFlash: showFlash,
    onSal: openTodaySal,
    onLessons: workspaceSettings.nav_learn
      ? () => navigate({ kind: 'lessons' })
      : undefined,
    onQuickNote: openNotes,
    onCalendar: workspaceSettings.nav_calendar
      ? () => navigate({ kind: 'calendar' })
      : undefined,
    onHome: () => navigate({ kind: 'home' }),
    onDocuments: () => navigate({ kind: 'documents' }),
    onPortfolio: () =>
      navigate({ kind: showAccountsNav ? projectsView : 'projects' }),
    onKnowledge: (id) => navigate({ kind: 'manual', id }),
    onTime: showTimeNav ? () => navigate({ kind: 'timeline' }) : undefined,
    onGoToTimer: workspaceSettings.show_time_tracking
      ? () => {
          const target = timerTarget()
          if (target === 'free-without-item') {
            showFlash(tr('The timer has no Item yet'))
          } else if (!target) {
            showFlash(tr('No timer to go to'))
          } else {
            navigate({ kind: target.kind, id: target.id })
          }
        }
      : undefined,
    onPickup: () => navigate({ kind: 'schematic' }),
    onPipeline: workspaceSettings.nav_pipeline
      ? () => navigate({ kind: 'pipeline' })
      : undefined,
    onQuickSwitcher: () => {
      if (dialog != null || deletePrompt != null || importExportOpen) {
        return
      }
      setQuickSwitcherOpen((open) => !open)
    },
    onNavBack: () => goBack(),
    onNavForward: () => goForward(),
  })

  const todayDailyNote = useMemo(() => {
    if (!ready) return null
    return rollDailyNoteIfNeeded().note
  }, [ready, tick])
  const pastDailyNotes = useMemo(
    () => (ready ? listPastDailyNotes() : []),
    [ready, tick],
  )
  const archivedProjects = useMemo(
    () => (ready ? listArchivedProjects() : []),
    [ready, tick],
  )
  /** Flattened active projects for the Projects browse page (core nav). */
  const projectsBrowseList = useMemo(() => {
    const rows: Array<{
      id: string
      name: string
      hot: boolean
      accountName: string | null
      hot_sort_order: number
    }> = []
    for (const account of tree) {
      for (const project of account.projects) {
        rows.push({
          id: project.id,
          name: project.name,
          hot: project.hot,
          accountName: account.name,
          hot_sort_order: project.hot_sort_order,
        })
      }
    }
    for (const project of unassignedProjects) {
      rows.push({
        id: project.id,
        name: project.name,
        hot: project.hot,
        accountName: null,
        hot_sort_order: project.hot_sort_order,
      })
    }
    rows.sort((a, b) => {
      if (a.hot !== b.hot) return a.hot ? -1 : 1
      if (a.hot && b.hot) {
        if (a.hot_sort_order !== b.hot_sort_order) {
          return a.hot_sort_order - b.hot_sort_order
        }
      }
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    })
    return rows
  }, [tree, unassignedProjects])
  const lessons = useMemo(() => (ready ? listLessons() : []), [ready, tick])
  const books = useMemo(() => (ready ? listBooks() : []), [ready, tick])

  // Lets the note editor link and open the elements of this vault.
  // Stays above the early returns: the lock and error screens must run the same hooks.
  const entityLinks = useMemo(
    () => ({
      search: (query: string) =>
        rankHits(
          buildHits(tree, unassignedProjects, accountsEnabled),
          query,
          8,
        ),
      open: navigate,
      tick,
    }),
    [tree, unassignedProjects, accountsEnabled, navigate, tick],
  )

  function handleCreateConfirm(value: string, parent?: CreateParent) {
    if (!dialog) return
    const openCreated = loadOpenOnCreatePref()
    if (dialog.type === 'account') {
      const acc = createAccount(value)
      refresh()
      if (openCreated) navigate({ kind: 'account', id: acc.id })
    } else if (dialog.type === 'project') {
      const aid = accountsEnabled
        ? (parent?.accountId ?? dialog.accountId ?? null)
        : null
      const prj = createProject({ account_id: aid, name: value })
      refresh()
      if (openCreated) navigate({ kind: 'project', id: prj.id })
    } else if (dialog.type === 'tema') {
      const projectId = parent?.projectId || dialog.projectId
      if (!projectId) return
      const host = getProject(projectId)
      const cfg = host ? getProjectConfig(host) : null
      const defaultStage =
        (cfg?.stages.find((s) => s.id === 'sviluppo')?.id ??
          cfg?.stages[0]?.id ??
          'sviluppo') as TemaStage
      const tema = createTema(
        projectId,
        value,
        '',
        defaultStage,
        dialog.dueAt ?? null,
        null,
        2,
        null,
      )
      refresh()
      if (openCreated) navigate({ kind: 'tema', id: tema.id })
    } else if (dialog.type === 'item') {
      const projectId = parent?.projectId || dialog.projectId
      if (!projectId) return
      const temaId =
        parent?.temaId !== undefined ? parent.temaId : dialog.temaId
      const itm = createItem({
        project_id: projectId,
        tema_id: temaId,
        title: value,
        due_at: dialog.dueAt ?? undefined,
      })
      const relate = dialog.relateToItemId && parent?.related !== false
      if (dialog.relateToItemId && relate) {
        try {
          addItemRelation(dialog.relateToItemId, itm.id, 'related')
        } catch (err) {
          showFlash(
            err instanceof Error ? err.message : tr('Could not relate Items'),
          )
        }
      }
      refresh()
      if (openCreated || relate) {
        navigate({ kind: 'item', id: itm.id })
      }
    } else if (dialog.type === 'note') {
      const n = createNote(
        value.trim() || formatNoteTitleNow(),
        '',
        null,
        dialog.noteKind,
      )
      refresh()
      setNoteFocusBody(false)
      if (openCreated) navigate({ kind: 'note', id: n.id })
    }
    setDialog(null)
  }

  if (error) {
    if (vaultUnreadable) return <VaultErrorScreen detail={error} />
    return (
      <div className="boot-error">
        <h1>{tr('TWICE')}</h1>
        <p>{error}</p>
      </div>
    )
  }

  if (locked) {
    return (
      <PasswordDialog
        mode="unlock"
        workspaceName={getActiveWorkspace().name}
        busy={unlockBusy}
        error={unlockError}
        onSubmit={(pw) => {
          void handleUnlock(pw)
        }}
      />
    )
  }

  const importControls = (
    <>
      <input
        ref={importFileRef}
        type="file"
        accept=".b64,.json,text/plain,application/json"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0] ?? null
          e.target.value = ''
          if (!file) return
          await importVaultFromText(file)
        }}
      />

      {importPasswordOpen ? (
        <PasswordDialog
          mode="import"
          busy={importPasswordBusy}
          error={importPasswordError}
          onSubmit={(pw) => {
            void importEncryptedWithPassword(pw)
          }}
          onCancel={() => {
            if (importPasswordBusy) return
            setImportPasswordOpen(false)
            setPendingImportText(null)
            setImportPasswordError(null)
          }}
        />
      ) : null}
    </>
  )

  const flashToast = flash && (
    <div className="flash-toast" role="status">
      <span className="flash-toast-message">{flash.message}</span>
      {flash.openPath ? (
        <button
          type="button"
          className="flash-toast-open"
          title={flash.openPath}
          onClick={() => {
            void revealInFolder(flash.openPath!)
          }}
        >{tr('Open')}</button>
      ) : null}
    </div>
  )

  const closePrompt = closePromptOpen ? (
    <CloseBehaviorDialog
      onCancel={() => {
        setClosePromptOpen(false)
        void clearDesktopCloseAsk()
      }}
      onBackground={() => {
        setCloseBehavior('background')
        setClosePromptOpen(false)
        void hideMainToTray()
      }}
      onQuit={() => {
        setCloseBehavior('quit')
        setClosePromptOpen(false)
        void quitDesktopApp()
      }}
    />
  ) : null

  if (welcome) {
    return (
      <>
        <WelcomeView
          busy={importPasswordBusy}
          onNewProject={() => startFromWelcome(false)}
          onDemo={() => startFromWelcome(true)}
          onImport={openImportPicker}
        />
        {importControls}
        {flashToast}
        {closePrompt}
      </>
    )
  }

  if (!ready) {
    return (
      <div className="boot">
        <div className="boot-brand">{tr('TWICE')}</div>
        <p>{tr('Opening vault…')}</p>
      </div>
    )
  }

  return (
    <EntityLinksContext.Provider value={entityLinks}>
    <div
      className={`app-shell${rail ? ' sidebar-rail' : ''}${flyout ? ' sidebar-flyout' : ''}`}
    >
      {flyout ? (
        <div
          className="sidebar-backdrop"
          role="presentation"
          onClick={() => setFlyoutOn(null)}
        />
      ) : null}
      {rail && !flyout ? (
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
      ) : null}
      {rail && !flyout && workspaceSettings.show_time_tracking ? (
        <div className="shell-timer-pill-wrap">
          <ShellTimer
            variant="pill"
            onChanged={refresh}
            onFlash={showFlash}
            onOpenItem={(id) => navigate({ kind: 'item', id })}
            onOpenTema={(id) => navigate({ kind: 'tema', id })}
          />
        </div>
      ) : null}
      <Sidebar
        projectsView={showAccountsNav ? projectsView : 'projects'}
        onTimerChanged={refresh}
        onFlash={showFlash}
        rail={rail && !flyout}
        onToggleCollapse={toggleSidebar}
        tree={tree}
        unassignedProjects={unassignedProjects}
        selection={selection}
        onSelect={navigate}
        onCreateProject={(accountId) => {
          navigate({
            kind: 'new-project',
            ...(accountId ? { accountId } : {}),
          })
        }}
        onCreateTema={(projectId) => setDialog({ type: 'tema', projectId })}
        onCreateItem={(projectId, temaId) =>
          setDialog({ type: 'item', projectId, temaId })
        }
        onMoveItem={moveItemTo}
        onOpenNotes={openNotes}
        onOpenTodaySal={openTodaySal}
        updateAvailableVersion={availableUpdate?.version ?? null}
        onUpdateAvailableClick={() => setUpdatePromptOpen(true)}
        workspaceSettings={workspaceSettings}
        vaults={workspaceMode === 'multi' ? workspaces : undefined}
        activeVaultId={activeWorkspaceId}
        vaultBusy={workspaceBusy}
        onSwitchVault={(id) => {
          void handleSwitchWorkspace(id)
        }}
        onCreateVault={() => setWorkspaceDialogOpen(true)}
      />

      {importControls}

      <main className="main">
        {whatsNew ? (
          <WhatsNewView
            payload={whatsNew}
            onDismiss={() => dismissWhatsNew(whatsNew)}
          />
        ) : (
          <>
        {selection.kind === 'home' && (
          <HomeView
            onOpenUpdates={() => navigate({ kind: 'updates' })}
            showTimeTrackingUi={showTimeTrackingUi}
            workspaceSettings={workspaceSettings}
          />
        )}

        {selection.kind === 'updates' && (
          <UpdatesView
            onBack={() => goBack(() => replaceNav({ kind: 'home' }))}
            backLabel={historyBackLabel ?? tr('Home')}
          />
        )}

        {selection.kind === 'schematic' && (
          <SchematicView
            tick={tick}
            onCreateFirstProject={
              tree.every((a) => a.projects.length === 0) &&
              unassignedProjects.length === 0
                ? () => navigate({ kind: 'new-project' })
                : undefined
            }
            backLabel={historyBackLabel ?? tr('Home')}
            onBack={() => goBack(() => replaceNav({ kind: 'home' }))}
            onOpenProject={(id) => navigate({ kind: 'project', id })}
            onOpenTema={(id) => navigate({ kind: 'tema', id })}
            onOpenItem={(id) => navigate({ kind: 'item', id })}
            onCreateItem={(projectId, temaId) =>
              setDialog({ type: 'item', projectId, temaId })
            }
            onCreateTema={(projectId) =>
              setDialog({ type: 'tema', projectId })
            }
            onChanged={refresh}
          />
        )}

        {selection.kind === 'sals' && (
          <SalListView
            tick={tick}
            backLabel={historyBackLabel ?? tr('Home')}
            onBack={() => goBack(() => replaceNav({ kind: 'home' }))}
            onOpen={(id) => navigate({ kind: 'sal', id })}
            onOpenToday={openTodaySal}
            onDelete={(sal) =>
              setDeletePrompt({
                kind: 'sal',
                id: sal.id,
                title: tr('Delete Progress'),
                message: tr('Delete “{0}”? Project tiles and notes for that day will be removed.', salTitle(sal)),
                after: { kind: 'sals' },
              })
            }
          />
        )}

        {selection.kind === 'sal' && getSal(selection.id) && (
          <SalEditorView
            sal={getSal(selection.id)!}
            tree={tree}
            tick={tick}
            onBack={() => goBack(() => replaceNav({ kind: 'schematic' }))}
            backLabel={historyBackLabel ?? tr('Pickup')}
            onOpenHistory={() => navigate({ kind: 'sals' })}
            onDelete={() => {
              const sal = getSal(selection.id)!
              setDeletePrompt({
                kind: 'sal',
                id: sal.id,
                title: tr('Delete Progress'),
                message: tr('Delete “{0}”? Project tiles and notes for that day will be removed.', salTitle(sal)),
                after: { kind: 'sals' },
              })
            }}
            onOpenProject={(id) => navigate({ kind: 'project', id })}
            onOpenTema={(id) => navigate({ kind: 'tema', id })}
            onChanged={refresh}
          />
        )}

        {selection.kind === 'pipeline' && workspaceSettings.nav_pipeline && (
          <PipelineView
            tree={tree}
            unassignedProjects={unassignedProjects}
            backLabel={historyBackLabel ?? tr('Home')}
            onBack={() => goBack(() => replaceNav({ kind: 'home' }))}
            onOpenTema={(id) => navigate({ kind: 'tema', id })}
            onOpenItem={(id) => navigate({ kind: 'item', id })}
            onChanged={refresh}
          />
        )}

        {selection.kind === 'calendar' && workspaceSettings.nav_calendar && (
          <CalendarView
            tree={tree}
            unassignedProjects={unassignedProjects}
            tick={tick}
            backLabel={historyBackLabel ?? tr('Home')}
            onBack={() => goBack(() => replaceNav({ kind: 'home' }))}
            onOpenTema={(id) => navigate({ kind: 'tema', id })}
            onOpenItem={(id) => navigate({ kind: 'item', id })}
            onCreateTema={(day) =>
              setDialog({
                type: 'tema',
                projectId: '',
                pickProject: true,
                dueAt: day,
              })
            }
            onCreateItem={(day) =>
              setDialog({
                type: 'item',
                projectId: '',
                temaId: null,
                pickParent: true,
                dueAt: day,
              })
            }
            onChanged={refresh}
          />
        )}

        {selection.kind === 'timeline' && showTimeNav && (
          <TimelineView
            tree={tree}
            unassignedProjects={unassignedProjects}
            accountsEnabled={accountsEnabled}
            backLabel={historyBackLabel ?? tr('Home')}
            onBack={() => goBack(() => replaceNav({ kind: 'home' }))}
            onOpenProject={(id) => navigate({ kind: 'project', id })}
            onOpenItem={(id) => navigate({ kind: 'item', id })}
            onOpenTema={(id) => navigate({ kind: 'tema', id })}
          />
        )}

        {selection.kind === 'settings' && (
          <SettingsView
            theme={theme}
            onThemeChange={setTheme}
            backLabel={historyBackLabel ?? tr('Home')}
            onBack={() => goBack(() => replaceNav({ kind: 'home' }))}
            onUpdateCheckResult={reportFromSettings}
            workspaceSettings={workspaceSettings}
          />
        )}

        {(selection.kind === 'workspace-settings' ||
          selection.kind === 'workspaces') && (
          <WorkspaceSettingsView
            key={activeWorkspaceId}
            workspaceName={getActiveWorkspace().name}
            settings={rawWorkspaceSettings}
            busy={workspaceBusy}
            onChangeEntityConfig={applyEntityConfig}
            backLabel={historyBackLabel ?? tk('nav.home')}
            onBack={() => goBack(() => replaceNav({ kind: 'home' }))}
            onExport={() => {
              exportVault()
            }}
            onImport={() => {
              pendingCreateRef.current = null
              openImportPicker()
            }}
            vaultsSection={
            <WorkspacesView
              workspaces={workspaces}
              activeId={activeWorkspaceId}
              busy={workspaceBusy}
              workspaceMode={workspaceMode}
              onSwitch={(id) => {
                void handleSwitchWorkspace(id)
              }}
              onCreate={() => setWorkspaceDialogOpen(true)}
              onRename={(id) => setRenameWorkspaceId(id)}
              onDelete={(id) => {
                const w = workspaces.find((x) => x.id === id)
                if (!w) return
                if (workspaces.length <= 1) {
                  showFlash(tr('Create another vault before deleting this one'))
                  return
                }
                setDeleteWorkspaceError(null)
                setDeleteWorkspacePrompt({
                  id: w.id,
                  name: w.name,
                  encrypted: isWorkspaceEncrypted(w.id),
                })
              }}
              onOpenImportExport={() => {
                pendingCreateRef.current = null
                setImportExportOpen(true)
              }}
            />
            }
            onSettingsRestored={() => {
              setWorkspaceSettings(getWorkspaceSettings())
              refresh()
            }}
            onFlash={showFlash}
          />
        )}

        {selection.kind === 'properties-editor' && (
          <PropertiesEditorView
            key={activeWorkspaceId}
            settings={workspaceSettings}
            busy={workspaceBusy}
            onChangeEntityConfig={applyEntityConfig}
            backLabel={historyBackLabel ?? tk('nav.home')}
            onBack={() => goBack(() => replaceNav({ kind: 'home' }))}
          />
        )}

        {selection.kind === 'notes' && todayDailyNote && (
          <DailyNotesView
            note={todayDailyNote}
            pastDailyNotes={pastDailyNotes}
            onBack={() => goBack(() => replaceNav({ kind: 'home' }))}
            onChangeBody={(body) => {
              // Empty calendar dailies are not persisted; clearing deletes.
              saveTodayDailyNoteBody(body)
              refresh()
            }}
            onOpenPast={(id) => {
              setNoteFocusBody(false)
              navigate({ kind: 'note', id })
            }}
            onCreateNote={() => setDialog({ type: 'note', noteKind: 'quick' })}
          />
        )}

        {selection.kind === 'note' && getNote(selection.id) && (
          <NoteEditorView
            note={getNote(selection.id)!}
            focusBody={noteFocusBody}
            tick={tick}
            onFlash={showFlash}
            onDocsChanged={refresh}
            onBack={() => {
              setNoteFocusBody(false)
              goBack(() => replaceNav({ kind: 'notes' }))
            }}
            backLabel={historyBackLabel ?? tr('Notes')}
            onDelete={() => {
              const note = getNote(selection.id)!
              setDeletePrompt({
                kind: 'note',
                id: note.id,
                title: tr('Delete note “{0}”?', note.title),
                message: tr('This permanently removes the note.'),
                after: { kind: 'notes' },
              })
            }}
            onMarkAsLesson={
              workspaceSettings.nav_learn
                ? () => {
                    const note = getNote(selection.id)
                    if (!note) return
                    const lesson = copyNoteToLesson(note)
                    refresh()
                    showFlash(tr('Page created — the note stays in Notes'))
                    if (loadOpenOnCreatePref()) {
                      navigate({ kind: 'lesson', id: lesson.id })
                    }
                  }
                : undefined
            }
            onChange={(patch) => {
              const current = getNote(selection.id)
              if (!current) return
              const nextBody =
                patch.body !== undefined ? patch.body : current.body
              if (
                isCalendarDailyNoteTitle(current.title) &&
                !nextBody.trim()
              ) {
                deleteNote(current.id)
                refresh()
                setNoteFocusBody(false)
                replaceNav({ kind: 'notes' })
                return
              }
              updateNote(selection.id, patch)
              refresh()
            }}
          />
        )}

        {selection.kind === 'lessons' && workspaceSettings.nav_learn && (
          <LessonsListView
            onOpenManual={(id) => navigate({ kind: 'manual', id })}
            lessons={lessons}
            books={books}
            onCreateLesson={(bookId) => {
              const lesson = createLesson({ title: '', book_id: bookId })
              refresh()
              navigate({ kind: 'lesson', id: lesson.id })
            }}
            onCreateBook={(title) => {
              createBook(title)
              refresh()
            }}
            onRenameBook={(id, title) => {
              renameBook(id, title)
              refresh()
            }}
            onBookColor={(id, color) => {
              setBookColor(id, color)
              refresh()
            }}
            onDeleteBook={(id) => {
              deleteBook(id)
              refresh()
            }}
            backLabel={historyBackLabel ?? tr('Home')}
            onBack={() => goBack(() => replaceNav({ kind: 'home' }))}
            onOpen={(id) => navigate({ kind: 'lesson', id })}
          />
        )}

        {selection.kind === 'lesson' &&
          workspaceSettings.nav_learn &&
          getLesson(selection.id) && (
          <LessonEditorView
            lesson={getLesson(selection.id)!}
            books={books}
            sourceItem={
              getLesson(selection.id)!.source_item_id
                ? getItem(getLesson(selection.id)!.source_item_id!)
                : null
            }
            onBack={() => goBack(() => replaceNav({ kind: 'lessons' }))}
            backLabel={historyBackLabel ?? tr('Books')}
            onOpenSourceItem={(id) => navigate({ kind: 'item', id })}
            onDelete={() => {
              const lesson = getLesson(selection.id)!
              setDeletePrompt({
                kind: 'lesson',
                id: lesson.id,
                title: tr('Delete page “{0}”?', lesson.title),
                message:
                  tr('This permanently removes the page. The source Item is left untouched.'),
                after: { kind: 'lessons' },
              })
            }}
            onChange={(patch) => {
              updateLesson(selection.id, patch)
              refresh()
            }}
          />
        )}

        {selection.kind === 'accounts' && showAccountsNav && (
          <AccountsListView
            tree={tree}
            onBack={() => goBack(() => replaceNav({ kind: 'schematic' }))}
            backLabel={historyBackLabel ?? tk('nav.pickup')}
            onSwitchView={switchProjectsView}
            onOpen={(id) => navigate({ kind: 'account', id })}
            onCreate={() => setDialog({ type: 'account' })}
            onColorChange={(id, color) => {
              updateAccount(id, { color })
              refresh()
            }}
            showTimeTrackingUi={showTimeTrackingUi}
          />
        )}

        {selection.kind === 'documents' && (
          <DocumentsView
            onBack={() => goBack(() => replaceNav({ kind: 'schematic' }))}
            backLabel={historyBackLabel ?? tk('nav.pickup')}
            onOpen={(sel) => navigate(sel)}
            onFlash={showFlash}
          />
        )}

        {selection.kind === 'projects' && (
          <ProjectsListView
            projects={projectsBrowseList}
            onBack={() => goBack(() => replaceNav({ kind: 'schematic' }))}
            backLabel={historyBackLabel ?? tk('nav.pickup')}
            onOpen={(id) => navigate({ kind: 'project', id })}
            onOpenManual={(id) => navigate({ kind: 'manual', id })}
            onCreate={() => navigate({ kind: 'new-project' })}
            onSwitchView={showAccountsNav ? switchProjectsView : undefined}
            showAccounts={accountsEnabled}
            showTimeTrackingUi={showTimeTrackingUi}
          />
        )}

        {selection.kind === 'manual' && getProject(selection.id) && (
          <ManualView
            key={selection.id}
            project={getProject(selection.id)!}
            pageId={selection.pageId}
            onSelectPage={(pageId) => replaceNav({ kind: 'manual', id: selection.id, pageId })}
            onBack={() => goBack(() => replaceNav({ kind: 'project', id: selection.id }))}
            backLabel={historyBackLabel ?? getProject(selection.id)!.name}
            onChanged={refresh}
            onOpenProject={() => navigate({ kind: 'project', id: selection.id })}
            onOpenTema={(id) => navigate({ kind: 'tema', id })}
            onOpenItem={(id) => navigate({ kind: 'item', id })}
            onNotify={showFlash}
          />
        )}

        {selection.kind === 'archive' && (
          <ArchiveView
            projects={archivedProjects}
            onBack={() => goBack(() => replaceNav({ kind: 'schematic' }))}
            backLabel={historyBackLabel ?? tk('nav.pickup')}
            onOpen={(id) => navigate({ kind: 'project', id })}
            onRestore={(id) => {
              setProjectArchived(id, false)
              refresh()
              showFlash(tr('Project restored'))
            }}
            showAccounts={accountsEnabled}
            showTimeTrackingUi={showTimeTrackingUi}
          />
        )}

        {selection.kind === 'new-project' && (
          <NewProjectView
            key={`${selection.accountId ?? ''}:${accountsEnabled ? 'a' : 'n'}`}
            accounts={tree}
            accountsEnabled={accountsEnabled}
            initialAccountId={
              accountsEnabled ? selection.accountId ?? '' : ''
            }
            onBack={() => goBack(() => replaceNav({ kind: 'projects' }))}
            backLabel={historyBackLabel ?? tk('nav.portfolio')}
            onCreate={({ name, accountId }) => {
              const prj = createProject({
                account_id: accountsEnabled ? accountId : null,
                name,
              })
              refresh()
              if (loadOpenOnCreatePref()) {
                replaceNav({ kind: 'project', id: prj.id })
              } else {
                goBack(() => replaceNav({ kind: 'projects' }))
              }
            }}
          />
        )}

        {selection.kind === 'account' &&
          showAccountsNav &&
          selectedAccount && (
          <AccountView
            account={selectedAccount}
            projects={
              tree.find((a) => a.id === selectedAccount.id)?.projects ?? []
            }
            onBack={() => goBack(() => replaceNav({ kind: 'accounts' }))}
            backLabel={historyBackLabel ?? tk('nav.portfolio')}
            onNameChange={(name) => {
              updateAccount(selectedAccount.id, { name })
              refresh()
            }}
            onNotesChange={(notes) => {
              updateAccount(selectedAccount.id, { notes })
              refresh()
            }}
            onDelete={() => {
              const c = countAccountChildren(selectedAccount.id)
              setDeletePrompt({
                kind: 'account',
                id: selectedAccount.id,
                title: tr('Delete account “{0}”?', selectedAccount.name),
                message: tr('This permanently removes the account and {0}, {1}, and {2}.', plural(c.projects, 'project', 'projects'), plural(c.temi, 'topic', 'topics'), plural(c.items, 'Item', 'Items')),
                after: { kind: 'accounts' },
              })
            }}
            onOpenProject={(id) => navigate({ kind: 'project', id })}
            onCreateProject={() =>
              navigate({
                kind: 'new-project',
                accountId: selectedAccount.id,
              })
            }
            showTimeTrackingUi={showTimeTrackingUi}
          />
        )}

        {selection.kind === 'project' && projectBundle && (
          <ProjectView
            onOpenManual={() => navigate({ kind: 'manual', id: projectBundle.project.id })}
            onMoveItem={moveItemTo}
            project={projectBundle.project}
            account={projectBundle.account}
            accounts={tree}
            temi={projectBundle.temi}
            looseItems={projectBundle.looseItems}
            itemSort={itemListSort}
            onItemSortChange={(next) => {
              setItemListSort(next)
              saveItemListSortPref(next)
            }}
            onBack={() =>
              goBack(() =>
                replaceNav(
                  accountsEnabled && projectBundle.account
                    ? { kind: 'account', id: projectBundle.account.id }
                    : { kind: 'projects' },
                ),
              )
            }
            backLabel={
              historyBackLabel ??
              (accountsEnabled ? projectBundle.account?.name : undefined) ??
              tk('nav.projects')
            }
            accountsEnabled={accountsEnabled}
            onOpenAccount={
              accountsEnabled && projectBundle.account
                ? () =>
                    navigate({
                      kind: 'account',
                      id: projectBundle.account!.id,
                    })
                : undefined
            }
            onOpenItem={(id) => navigate({ kind: 'item', id })}
            onOpenTema={(id) => navigate({ kind: 'tema', id })}
            onCreateTema={() =>
              setDialog({ type: 'tema', projectId: projectBundle.project.id })
            }
            onCreateItem={(temaId) =>
              setDialog({
                type: 'item',
                projectId: projectBundle.project.id,
                temaId,
              })
            }
            onDelete={() => {
              const c = countProjectChildren(projectBundle.project.id)
              setDeletePrompt({
                kind: 'project',
                id: projectBundle.project.id,
                title: tr('Delete project “{0}”?', projectBundle.project.name),
                message: tr('This permanently removes the project and {0} and {1}.', plural(c.temi, 'topic', 'topics'), plural(c.items, 'Item', 'Items')),
                after: projectBundle.account
                  ? { kind: 'account', id: projectBundle.account.id }
                  : { kind: 'projects' },
              })
            }}
            onArchive={() => {
              setProjectArchived(projectBundle.project.id, true)
              refresh()
              showFlash(tr('Project archived'))
              replaceNav({ kind: 'archive' })
            }}
            onUnarchive={() => {
              setProjectArchived(projectBundle.project.id, false)
              refresh()
              showFlash(tr('Project restored'))
            }}
            onToggleHot={() => {
              const next = !projectBundle.project.hot
              setProjectHot(projectBundle.project.id, next)
              refresh()
              showFlash(next ? tr('Marked Hot') : tr('Unmarked Hot'))
            }}
            projectConfig={getProjectConfig(projectBundle.project)}
            onNameChange={(name) => {
              updateProject(projectBundle.project.id, { name })
              refresh()
            }}
            onNotesChange={(summary) => {
              updateProject(projectBundle.project.id, { summary })
              refresh()
            }}
            onStartDateChange={(start_date) => {
              updateProject(projectBundle.project.id, {
                start_date: start_date || null,
              })
              refresh()
            }}
            onAccountChange={(accountId) => {
              moveProject(projectBundle.project.id, accountId)
              refresh()
              showFlash(accountId ? tr('Account updated') : tr('Account cleared'))
            }}
            showTimeTrackingUi={showTimeTrackingUi}
            {...(() => {
              const cfg = getProjectConfig(projectBundle.project)
              return {
                showUrls: Boolean(cfg.project_urls),
                showLocalPaths: Boolean(cfg.project_local_paths),
                showDocuments: Boolean(cfg.project_documents),
              }
            })()}
            onSectionFlagsChange={(patch) => {
              try {
                updateProjectSectionFlags(projectBundle.project.id, patch)
                refresh()
              } catch (err) {
                showFlash(
                  err instanceof Error
                    ? err.message
                    : tr('Could not update project sections'),
                )
              }
            }}
            linksTick={tick}
            onLinksChanged={refresh}
            onFlash={showFlash}
          />
        )}

        {selection.kind === 'tema' && selectedTema && projectBundle && (
          <TemaView
            onOpenManual={(pageId) =>
              navigate({ kind: 'manual', id: selectedTema.project_id, pageId })
            }
            onAddToManual={() => setManualAsk({ temaId: selectedTema.id, closing: false })}
            onItemStatusChange={setItemStatus}
            onItemReorder={reorderItems}
            tema={selectedTema}
            project={projectBundle.project}
            account={projectBundle.account}
            items={
              projectBundle.temi.find((t) => t.id === selectedTema.id)
                ?.items ?? []
            }
            itemSort={itemListSort}
            onItemSortChange={(next) => {
              setItemListSort(next)
              saveItemListSortPref(next)
            }}
            onBack={() =>
              goBack(() =>
                replaceNav({
                  kind: 'project',
                  id: selectedTema.project_id,
                }),
              )
            }
            backLabel={historyBackLabel ?? projectBundle.project.name}
            onOpenAccount={
              projectBundle.account
                ? () =>
                    navigate({
                      kind: 'account',
                      id: projectBundle.account!.id,
                    })
                : undefined
            }
            onOpenProject={() =>
              navigate({
                kind: 'project',
                id: selectedTema.project_id,
              })
            }
            onOpenItem={(id) => navigate({ kind: 'item', id })}
            onCreateItem={() =>
              setDialog({
                type: 'item',
                projectId: selectedTema.project_id,
                temaId: selectedTema.id,
              })
            }
            onDelete={() => {
              const c = countTemaChildren(selectedTema.id)
              setDeletePrompt({
                kind: 'tema',
                id: selectedTema.id,
                title: tr('Delete topic “{0}”?', selectedTema.title),
                message: tr('This permanently removes the topic and {0} inside it.', plural(c.items, 'Item', 'Items')),
                after: {
                  kind: 'project',
                  id: selectedTema.project_id,
                },
              })
            }}
            onChange={(patch) => {
              updateTema(selectedTema.id, patch)
              refresh()
            }}
            onTimeChanged={refresh}
            showTimeTrackingUi={showTimeTrackingUi}
            linksTick={tick}
            onLinksChanged={refresh}
            onFlash={showFlash}
          />
        )}

        {selection.kind === 'item' && selectedItem && (
          <ItemEditor
            item={selectedItem}
            project={projectBundle?.project ?? getProject(selectedItem.project_id)}
            account={projectBundle?.account ?? null}
            temi={projectBundle?.allTemi ?? listTemiForProject(selectedItem.project_id)}
            sourceItem={
              selectedItem.source_item_id
                ? getItem(selectedItem.source_item_id)
                : null
            }
            onOpenSourceItem={(id) => navigate({ kind: 'item', id })}
            onOpenItem={(id) => navigate({ kind: 'item', id })}
            onCreateRelatedItem={() =>
              setDialog({
                type: 'item',
                projectId: selectedItem.project_id,
                temaId: selectedItem.tema_id,
                relateToItemId: selectedItem.id,
              })
            }
            onOpenAccount={
              accountsEnabled
                ? (id) => navigate({ kind: 'account', id })
                : undefined
            }
            backLabel={historyBackLabel ?? undefined}
            onBack={() =>
              goBack(() => {
                if (selectedItem.tema_id) {
                  replaceNav({ kind: 'tema', id: selectedItem.tema_id })
                } else {
                  replaceNav({
                    kind: 'project',
                    id: selectedItem.project_id,
                  })
                }
              })
            }
            onBackToProject={() =>
              navigate({ kind: 'project', id: selectedItem.project_id })
            }
            onBackToTema={(id) => navigate({ kind: 'tema', id })}
            onDelete={() => {
              const after: NavSelection = selectedItem.tema_id
                ? { kind: 'tema', id: selectedItem.tema_id }
                : { kind: 'project', id: selectedItem.project_id }
              setDeletePrompt({
                kind: 'item',
                id: selectedItem.id,
                title: tr('Delete Item “{0}”?', selectedItem.title),
                message: tr('This permanently removes the Item and its tracked time.'),
                after,
              })
            }}
            onMarkAsLesson={() => {
              const lesson = markItemAsLesson(selectedItem)
              refresh()
              showFlash(tr('Page created'))
              if (loadOpenOnCreatePref()) {
                navigate({ kind: 'lesson', id: lesson.id })
              }
            }}
            linksTick={tick}
            onLinksChanged={refresh}
            onFlash={showFlash}
            onChange={(patch) => {
              if (patch.status && patch.status !== selectedItem.status) {
                logActivity(
                  'status_changed',
                  selectedItem.id,
                  `${selectedItem.status} → ${patch.status}`,
                )
              }
              updateItem(selectedItem.id, patch)
              refresh()
            }}
            onTimeChanged={refresh}
            showTimeTrackingUi={showTimeTrackingUi}
          />
        )}
          </>
        )}
      </main>

      <SaveErrorBanner
        onSaved={() => showFlash(tr('Changes saved'))}
        onExport={exportVault}
      />
      <LiveCopyErrorBanner
        onOpen={() => navigate({ kind: 'workspace-settings' })}
      />

      <VaultLock key={activeWorkspaceId} onError={showFlash} />

      {flashToast}

      {updatePromptOpen && availableUpdate ? (
        <ConfirmDialog
          title={tr('Update available')}
          message={
            updateError
              ? tr('Install failed: {0}', updateError)
              : tr('Version {0} is ready (you have {1}). Download and install now? The app will relaunch when finished.', availableUpdate.version, availableUpdate.currentVersion)
          }
          confirmLabel={
            updateInstalling
              ? tr('Installing…')
              : updateError
                ? tr('Try again')
                : tr('Download & install')
          }
          cancelLabel={tr('Later')}
          danger={false}
          onCancel={() => {
            if (updateInstalling) return
            setUpdatePromptOpen(false)
            setUpdateError(null)
          }}
          onConfirm={() => {
            if (updateInstalling) return
            setUpdateError(null)
            showFlash(tr('Downloading and installing…'))
            void installAvailableUpdate().then((result) => {
              if (!result.ok) setUpdateError(result.message)
            })
          }}
        />
      ) : null}

      {deletePrompt && (
        <ConfirmDialog
          title={deletePrompt.title}
          message={deletePrompt.message}
          confirmLabel={tr('Delete')}
          onCancel={() => setDeletePrompt(null)}
          onConfirm={() => {
            const { kind, id, after } = deletePrompt
            if (kind === 'account') deleteAccount(id)
            else if (kind === 'project') deleteProject(id)
            else if (kind === 'tema') deleteTema(id)
            else if (kind === 'note') deleteNote(id)
            else if (kind === 'lesson') deleteLesson(id)
            else if (kind === 'sal') deleteSal(id)
            else deleteItem(id)
            setDeletePrompt(null)
            refresh()
            replaceNav(after)
            showFlash(
              kind === 'account'
                ? tr('Account deleted')
                : kind === 'project'
                  ? tr('Project deleted')
                  : kind === 'tema'
                    ? tr('Topic deleted')
                    : kind === 'note'
                      ? tr('Note deleted')
                      : kind === 'lesson'
                        ? tr('Page deleted')
                        : kind === 'sal'
                          ? tr('Progress deleted')
                          : tr('Item deleted'),
            )
          }}
        />
      )}

      {importExportOpen && (
        <ImportExportDialog
          onExport={() => {
            exportVault()
            setImportExportOpen(false)
          }}
          onImport={() => {
            setImportExportOpen(false)
            openImportPicker()
          }}
          onClose={() => setImportExportOpen(false)}
        />
      )}

      {officeArrivalOpen && ready && !locked ? (
        <OfficeArrivalDialog
          initialArrivedAt={defaultOfficeArrival()}
          onCancel={() => {
            officeArrivalSkippedRef.current = true
            setOfficeArrivalOpen(false)
          }}
          onConfirm={(arrivedAt, leaveMinutes) => {
            upsertOfficeArrival(arrivedAt, leaveMinutes)
            officeArrivalSkippedRef.current = false
            setOfficeArrivalOpen(false)
            refresh()
            showFlash(
              tr('Office arrival saved · leave marker +{0} on Calendar', formatOfficeDuration(leaveMinutes)),
            )
          }}
        />
      ) : null}

      {closePrompt}

      {helpFarewellOpen ? (
        <ConfirmDialog
          title={tr('You have seen all the help')}
          message={tr('You have opened the “?” of every page, so the tutorials are now turned off: you can turn them back on in Settings. If you still have some doubts and prefer to keep seeing the helpers, we leave the setting on, and you can turn this feature off at any time in Settings.')}
          confirmLabel={tr('Got it')}
          cancelLabel={tr('Keep the tutorials on')}
          danger={false}
          onCancel={() => answerHelpFarewell(false)}
          onConfirm={() => answerHelpFarewell(true)}
        />
      ) : null}

      {dialog && (
        <CreateDialog
          key={`${dialog.type}:${dialog.type === 'project' ? dialog.accountId ?? '' : ''}:${dialog.type === 'tema' || dialog.type === 'item' ? `${dialog.startDate ?? ''}:${dialog.dueAt ?? ''}` : ''}`}
          title={
            dialog.type === 'account'
              ? tr('New account')
              : dialog.type === 'project'
                ? tr('New project')
                : dialog.type === 'tema'
                  ? tr('New topic')
                  : dialog.type === 'note'
                    ? tr('New note')
                    : tr('New Item')
          }
          label={
            dialog.type === 'account'
              ? tr('Account name')
              : dialog.type === 'project'
                ? tr('Project name')
                : dialog.type === 'tema'
                  ? tr('Topic title')
                  : dialog.type === 'note'
                    ? tr('Note title')
                    : tr('Item title')
          }
          placeholder={
            dialog.type === 'item' ? tr('e.g. prepare customer demo') : undefined
          }
          initialValue={
            dialog.type === 'note' ? formatNoteTitleNow() : undefined
          }
          allowEmptyUseInitial={dialog.type === 'note'}
          accountOptions={
            dialog.type === 'project' && accountsEnabled
              ? tree.map((a) => ({ id: a.id, name: a.name }))
              : undefined
          }
          initialAccountId={
            dialog.type === 'project' && accountsEnabled
              ? dialog.accountId ?? ''
              : undefined
          }
          projectOptions={
            (dialog.type === 'tema' && dialog.pickProject) ||
            (dialog.type === 'item' && dialog.pickParent)
              ? [
                  ...tree.flatMap((a) =>
                    a.projects.map((p) => ({ id: p.id, name: p.name })),
                  ),
                  ...unassignedProjects.map((p) => ({
                    id: p.id,
                    name: p.name,
                  })),
                ]
              : undefined
          }
          temaOptions={
            dialog.type === 'item' && dialog.pickParent
              ? [
                  ...tree.flatMap((a) =>
                    a.projects.flatMap((p) =>
                      p.temi.map((t) => ({
                        id: t.id,
                        title: t.title,
                        projectId: p.id,
                      })),
                    ),
                  ),
                  ...unassignedProjects.flatMap((p) =>
                    p.temi.map((t) => ({
                      id: t.id,
                      title: t.title,
                      projectId: p.id,
                    })),
                  ),
                ]
              : undefined
          }
          initialProjectId={
            dialog.type === 'tema' || dialog.type === 'item'
              ? dialog.projectId
              : undefined
          }
          initialTemaId={
            dialog.type === 'item' ? dialog.temaId : undefined
          }
          pickProject={
            (dialog.type === 'tema' && dialog.pickProject) ||
            (dialog.type === 'item' && dialog.pickParent)
          }
          pickTema={dialog.type === 'item' && dialog.pickParent}
          relatedTitle={
            dialog.type === 'item' && dialog.relateToItemId
              ? getItem(dialog.relateToItemId)?.title
              : undefined
          }
          onCancel={() => setDialog(null)}
          onConfirm={handleCreateConfirm}
        />
      )}

      {workspaceDialogOpen && (
        <CreateWorkspaceDialog
          busy={workspaceBusy}
          onCancel={() => setWorkspaceDialogOpen(false)}
          vaults={workspaces}
          loadSettings={readVaultSettings}
          onCreate={(name, copy) => {
            void handleCreateWorkspace(name, copy)
          }}
          onImport={(name, copy) => {
            handleCreateWorkspaceImport(name, copy)
          }}
        />
      )}

      {renameWorkspaceId && (
        <CreateDialog
          title={tr('Rename vault')}
          label={tr('Vault name')}
          placeholder={tr('Vault name')}
          confirmLabel={tr('Rename')}
          initialValue={
            workspaces.find((w) => w.id === renameWorkspaceId)?.name ?? ''
          }
          onCancel={() => setRenameWorkspaceId(null)}
          onConfirm={(name) => {
            handleRenameWorkspace(renameWorkspaceId, name)
          }}
        />
      )}

      {deleteWorkspacePrompt && (
        <DeleteWorkspaceDialog
          workspaceName={deleteWorkspacePrompt.name}
          encrypted={deleteWorkspacePrompt.encrypted}
          busy={workspaceBusy}
          error={deleteWorkspaceError}
          onCancel={() => {
            if (workspaceBusy) return
            setDeleteWorkspacePrompt(null)
            setDeleteWorkspaceError(null)
          }}
          onConfirm={(password) => {
            void handleDeleteWorkspace(deleteWorkspacePrompt.id, password)
          }}
        />
      )}

      {quickSwitcherOpen && (
        <QuickSwitcher
          tree={tree}
          unassignedProjects={unassignedProjects}
          tick={tick}
          accountsEnabled={accountsEnabled}
          onOpen={navigate}
          onClose={() => setQuickSwitcherOpen(false)}
        />
      )}

      {manualAsk && getTema(manualAsk.temaId) ? (
        <ManualAddDialog
          key={manualAsk.temaId}
          tema={getTema(manualAsk.temaId)!}
          closing={manualAsk.closing}
          onClose={() => setManualAsk(null)}
          onAdded={refresh}
        />
      ) : null}
    </div>
    </EntityLinksContext.Provider>
  )
}
