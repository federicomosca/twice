import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type DragEvent,
} from 'react'
import { compareHotProjects, getWorkspaceEntityConfig } from '../db/queries'
import type {
  NavSelection,
  TreeAccount,
  TreeProject,
  WorkspaceSettings,
} from '../db/types'
import type { WorkspaceMeta } from '../lib/workspaces'
import type { WorkspaceMode } from '../lib/workspaceModePref'
import {
  DEFAULT_WORKSPACE_SETTINGS,
  workspaceShowsAccountsNav,
  workspaceShowsTimeNav,
} from '../db/queries'
import {
  IconAccount,
  IconBook,
  IconCalendar,
  IconItem,
  IconPenLine,
  IconPipeline,
  IconProject,
  IconQuickItems,
  IconSal,
  IconCollapse,
  IconExpand,
  IconHotFlame,
  IconPlus,
  IconPickup,
  IconSettings,
  IconSidebarToggle,
  IconTema,
  IconTimeline,
  IconTreeCollapsed,
  IconTreeExpanded,
  IconUpdateAvailable,
  IconWorkspaceSettings,
  IconPropertiesEditor,
} from './KindIcons'
import { BrandMark } from './BrandMark'
import { LiveCopyIndicator } from './LiveCopyIndicator'
import { ShellTimer } from './ShellTimer'
import { ListPriorityMark } from './PriorityMark'
import { useI18n } from '../hooks/useI18n'
import {
  isTemaComplete,
  isTemaListPriorityActive,
  itemVisualStatus,
  temaStatusRowClass,
} from '../lib/itemStatus'
import { compareTemiInProject } from '../lib/itemSort'

type FlatProject = TreeProject

type AccountProjectGroup = {
  id: string
  name: string
  color: string
  projects: FlatProject[]
}

type Props = {
  tree: TreeAccount[]
  /** Projects with no Account. */
  unassignedProjects?: TreeProject[]
  selection: NavSelection
  onSelect: (sel: NavSelection) => void
  /** Opens dedicated New project page (optional Account prefill). */
  onCreateProject: (accountId?: string) => void
  onCreateTema: (projectId: string) => void
  onCreateItem: (projectId: string, temaId: string | null) => void
  onMoveTema?: (temaId: string, projectId: string) => void
  onMoveItem?: (itemId: string, projectId: string, temaId: string | null) => void
  lessonsCount?: number
  /** Opens Notes (today’s Daily Note page). */
  onOpenNotes?: () => void
  /** Opens today’s SAL directly (sidebar SAL icon). */
  onOpenTodaySal?: () => void
  /** When set, show a discreet update badge next to Settings. */
  updateAvailableVersion?: string | null
  onUpdateAvailableClick?: () => void
  /** Active vault settings — gates additional nav + accounts tree. */
  workspaceSettings?: WorkspaceSettings
  workspaceMode?: WorkspaceMode
  workspaces?: WorkspaceMeta[]
  activeWorkspaceId?: string
  onSwitchWorkspace?: (id: string) => void
  /** Multi picklist “+ New workspace”. */
  onCreateWorkspace?: () => void
  onToggleCollapse?: () => void
  workspaceBusy?: boolean
  /** Refresh the app after the shell timer changes data. */
  onTimerChanged?: () => void
  /** “Keep core features only”: additional nav tiles are removed, not greyed. */
  coreOnly?: boolean
  onFlash?: (message: string, openPath?: string) => void
}

const WORKSPACE_PICK_NEW = '__new__'

type DragPayload =
  | { kind: 'tema'; id: string }
  | { kind: 'item'; id: string }

const DND_MIME = 'application/x-twice-tree'

function itemIconClass(status: string): string {
  if (status === 'done_pending') return 'kind-icon item-icon done_pending'
  if (status === 'done') return 'kind-icon item-icon done'
  if (status === 'suspended') return 'kind-icon item-icon suspended'
  if (status === 'in_progress') return 'kind-icon item-icon in_progress'
  return 'kind-icon item-icon todo'
}

function ItemStatusIcon({ status }: { status: string }) {
  return <IconItem className={itemIconClass(status)} status={status} />
}

function Chevron({ open }: { open: boolean }) {
  const Icon = open ? IconTreeExpanded : IconTreeCollapsed
  return <Icon className={`chevron kind-icon ${open ? 'open' : ''}`} />
}

/** Visual Account groups with projects A–Z inside each (Account stays an attribute). */
function groupProjectsByAccount(tree: TreeAccount[]): AccountProjectGroup[] {
  return tree
    .map((account) => ({
      id: account.id,
      name: account.name,
      color: account.color,
      projects: [...account.projects].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
      ),
    }))
    .filter((group) => group.projects.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

function collectProjectTreeIds(projects: FlatProject[]): string[] {
  const ids: string[] = []
  for (const project of projects) {
    ids.push(project.id)
    for (const tema of project.temi) ids.push(tema.id)
  }
  return ids
}

/** Open todos under Temi or Quick Items — drives Hot group ordering. */
function projectHasOpenTodos(project: FlatProject): boolean {
  if (project.looseItems.some((item) => item.status === 'todo')) return true
  return project.temi.some((tema) =>
    tema.items.some((item) => item.status === 'todo'),
  )
}

/**
 * Hot sidebar order: projects with ≥1 todo first (manual hot_sort_order),
 * then Hot with zero todos at the bottom of the Hot group.
 */
function compareHotSidebarProjects(a: FlatProject, b: FlatProject): number {
  const aOpen = projectHasOpenTodos(a)
  const bOpen = projectHasOpenTodos(b)
  if (aOpen !== bOpen) return aOpen ? -1 : 1
  return compareHotProjects(a, b)
}

function readPayload(e: DragEvent): DragPayload | null {
  try {
    const raw =
      e.dataTransfer.getData(DND_MIME) || e.dataTransfer.getData('text/plain')
    if (!raw) return null
    const data = JSON.parse(raw) as DragPayload
    if (data?.kind === 'tema' || data?.kind === 'item') return data
  } catch {
    /* ignore */
  }
  return null
}

function setPayload(e: DragEvent, payload: DragPayload) {
  const raw = JSON.stringify(payload)
  e.dataTransfer.setData(DND_MIME, raw)
  e.dataTransfer.setData('text/plain', raw)
  e.dataTransfer.effectAllowed = 'move'
}

type ProjectBranchProps = {
  project: FlatProject
  /** Flame icon in Hot group; project icon under accounts. */
  hot?: boolean
  expanded: (id: string) => boolean
  toggle: (id: string) => void
  isSel: (kind: NavSelection['kind'], id?: string) => boolean
  selectAndToggle: (kind: 'project' | 'tema', id: string) => void
  dropTarget: string | null
  setDropTarget: (id: string | null) => void
  allowDrop: (e: DragEvent) => void
  onDropProject: (e: DragEvent, projectId: string) => void
  onDropTema: (e: DragEvent, projectId: string, temaId: string) => void
  onSelect: (sel: NavSelection) => void
  onCreateTema: (projectId: string) => void
  onCreateItem: (projectId: string, temaId: string | null) => void
}

function ProjectBranch({
  project,
  hot = false,
  expanded,
  toggle,
  isSel,
  selectAndToggle,
  dropTarget,
  setDropTarget,
  allowDrop,
  onDropProject,
  onDropTema,
  onSelect,
  onCreateTema,
  onCreateItem,
}: ProjectBranchProps) {
  const projectOpen = expanded(project.id)
  const projectDrop = dropTarget === `project:${project.id}`
  const entity = getWorkspaceEntityConfig()
  /** Temi with ≥1 todo first, then the same ranking as items (same as Project page). */
  const sortedTemi = useMemo(
    () => [...project.temi].sort(compareTemiInProject),
    [project.temi],
  )
  // Finished work leaves the sidebar (still reachable from the Project page,
  // Pickup, search…). The Tema / item being viewed stays until you move away.
  const visibleTemi = sortedTemi.filter(
    (tema) =>
      !isTemaComplete(tema.items) ||
      isSel('tema', tema.id) ||
      tema.items.some((item) => isSel('item', item.id)),
  )
  const visibleLooseItems = project.looseItems.filter(
    (item) => item.status !== 'done' || isSel('item', item.id),
  )
  return (
    <div className="tree-project">
      <div
        className={`tree-row ${projectDrop ? 'drop-target' : ''}`}
        onDragOver={(e) => {
          allowDrop(e)
          setDropTarget(`project:${project.id}`)
        }}
        onDragLeave={() => setDropTarget(null)}
        onDrop={(e) => onDropProject(e, project.id)}
      >
        <button
          type="button"
          className="ghost tiny twisty"
          title={projectOpen ? 'Collapse' : 'Expand'}
          onClick={() => toggle(project.id)}
        >
          <Chevron open={projectOpen} />
        </button>
        <button
          type="button"
          className={`tree-btn project ${isSel('project', project.id) ? 'active' : ''}`}
          onClick={() => selectAndToggle('project', project.id)}
        >
          {hot ? (
            <IconHotFlame className="kind-icon tree-hot-flame" />
          ) : (
            <IconProject className="kind-icon" />
          )}
          <span className="tree-label">{project.name}</span>
        </button>
        <button
          type="button"
          className="ghost tiny"
          title="New tema"
          aria-label="New tema"
          data-tour="new-tema"
          onClick={() => onCreateTema(project.id)}
        >
          <IconPlus className="kind-icon" />
        </button>
      </div>

      {projectOpen && (
        <div className="tree-children level-1">
          {visibleTemi.map((tema) => {
            const temaOpen = expanded(tema.id)
            const temaDrop = dropTarget === `tema:${tema.id}`
            return (
              <div key={tema.id} className="tree-cluster">
                <div
                  className={`tree-row ${temaDrop ? 'drop-target' : ''}`}
                  onDragOver={(e) => {
                    allowDrop(e)
                    setDropTarget(`tema:${tema.id}`)
                  }}
                  onDragLeave={() => setDropTarget(null)}
                  onDrop={(e) => onDropTema(e, project.id, tema.id)}
                >
                  <button
                    type="button"
                    className="ghost tiny twisty"
                    title={temaOpen ? 'Collapse' : 'Expand'}
                    onClick={() => toggle(tema.id)}
                  >
                    <Chevron open={temaOpen} />
                  </button>
                  <button
                    type="button"
                    className={`tree-btn cluster ${temaStatusRowClass(tema.items)} ${isSel('tema', tema.id) ? 'active' : ''}`.trim()}
                    draggable
                    onDragStart={(e) => {
                      setPayload(e, { kind: 'tema', id: tema.id })
                    }}
                    onClick={() => selectAndToggle('tema', tema.id)}
                  >
                    <IconTema className="kind-icon" />
                    <ListPriorityMark
                      priority={tema.priority}
                      enabled={entity.tema_priority}
                      active={isTemaListPriorityActive(tema.items)}
                    />
                    <span className="tree-label">
                      {tema.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="ghost tiny"
                    title="New Item"
                    aria-label="New Item"
                    onClick={() => onCreateItem(project.id, tema.id)}
                  >
                    <IconPlus className="kind-icon" />
                  </button>
                </div>
                {temaOpen && (
                  <div className="tree-children level-2">
                    {tema.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`tree-btn item ${isSel('item', item.id) ? 'active' : ''}`}
                        draggable
                        onDragStart={(e) => {
                          setPayload(e, {
                            kind: 'item',
                            id: item.id,
                          })
                        }}
                        onClick={() =>
                          onSelect({ kind: 'item', id: item.id })
                        }
                      >
                        <ItemStatusIcon
                          status={itemVisualStatus(item)}
                        />
                        <span className="item-title">{item.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}

          <div
            className={`tree-cluster ${dropTarget === `quick:${project.id}` ? 'drop-target' : ''}`}
            onDragOver={(e) => {
              allowDrop(e)
              setDropTarget(`quick:${project.id}`)
            }}
            onDragLeave={() => setDropTarget(null)}
            onDrop={(e) => onDropProject(e, project.id)}
          >
            <div className="tree-row">
              <span className="tree-row-spacer" aria-hidden />
              <span className="tree-btn cluster tree-loose-label">
                <IconQuickItems className="kind-icon" />
                <span className="tree-label">Quick Items</span>
              </span>
              <button
                type="button"
                className="ghost tiny"
                title="New Quick Item"
                aria-label="New Quick Item"
                onClick={() => onCreateItem(project.id, null)}
              >
                <IconPlus className="kind-icon" />
              </button>
            </div>
            {visibleLooseItems.length > 0 ? (
              <div className="tree-children level-2">
                {visibleLooseItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`tree-btn item ${isSel('item', item.id) ? 'active' : ''}`}
                    draggable
                    onDragStart={(e) => {
                      setPayload(e, {
                        kind: 'item',
                        id: item.id,
                      })
                    }}
                    onClick={() =>
                      onSelect({ kind: 'item', id: item.id })
                    }
                  >
                    <ItemStatusIcon
                      status={itemVisualStatus(item)}
                    />
                    <span className="item-title">{item.title}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  )
}

export function Sidebar({
  tree,
  unassignedProjects = [],
  selection,
  onSelect,
  onCreateProject,
  onCreateTema,
  onCreateItem,
  onMoveTema,
  onMoveItem,
  lessonsCount = 0,
  onOpenNotes,
  onOpenTodaySal,
  updateAvailableVersion,
  onUpdateAvailableClick,
  workspaceSettings = DEFAULT_WORKSPACE_SETTINGS,
  workspaceMode = 'single',
  workspaces = [],
  activeWorkspaceId,
  onSwitchWorkspace,
  onCreateWorkspace,
  onToggleCollapse,
  onTimerChanged,
  onFlash,
  coreOnly = false,
  workspaceBusy = false,
}: Props) {
  const { t } = useI18n()
  /** Only explicitly true ids are open — default / missing = collapsed (startup safe). */
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const accountsEnabled = workspaceSettings.accounts_enabled
  const showTimeNav = workspaceShowsTimeNav(workspaceSettings)
  const showAccountsNav = workspaceShowsAccountsNav(workspaceSettings)
  const showMultiPick =
    workspaceMode === 'multi' &&
    workspaces.length > 0 &&
    Boolean(onSwitchWorkspace || onCreateWorkspace)

  const allProjects = useMemo(
    () => [...tree.flatMap((account) => account.projects), ...unassignedProjects],
    [tree, unassignedProjects],
  )
  const hotProjects = useMemo(
    () =>
      allProjects
        .filter((project) => project.hot)
        .sort(compareHotSidebarProjects),
    [allProjects],
  )
  /** Hot projects live only under Hot (one row each), not again under Account. */
  const accountGroups = useMemo(() => {
    if (!accountsEnabled) return []
    return groupProjectsByAccount(tree)
      .map((group) => ({
        ...group,
        projects: group.projects.filter((project) => !project.hot),
      }))
      .filter((group) => group.projects.length > 0)
  }, [tree, accountsEnabled])
  const unassignedNonHot = useMemo(() => {
    const base = accountsEnabled
      ? unassignedProjects
      : allProjects
    return [...base]
      .filter((project) => !project.hot)
      .sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
      )
  }, [unassignedProjects, allProjects, accountsEnabled])
  const projects = useMemo(
    () => [
      ...hotProjects,
      ...accountGroups.flatMap((group) => group.projects),
      ...unassignedNonHot,
    ],
    [hotProjects, accountGroups, unassignedNonHot],
  )
  const allIds = useMemo(() => collectProjectTreeIds(projects), [projects])

  const expanded = (id: string) => expandedIds[id] === true

  const toggle = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const collapseIds = (ids: string[]) => {
    setExpandedIds((prev) => {
      const next = { ...prev }
      for (const id of ids) delete next[id]
      return next
    })
  }

  const expandIds = (ids: string[]) => {
    setExpandedIds((prev) => {
      const next = { ...prev }
      for (const id of ids) next[id] = true
      return next
    })
  }

  // Reveal ancestors only when the current selection is nested (not on cold start).
  useEffect(() => {
    if (selection.kind === 'tema') {
      for (const p of projects) {
        if (p.temi.some((t) => t.id === selection.id)) {
          expandIds([p.id])
          return
        }
      }
    }
    if (selection.kind === 'item') {
      for (const p of projects) {
        if (p.looseItems.some((i) => i.id === selection.id)) {
          expandIds([p.id])
          return
        }
        for (const t of p.temi) {
          if (t.items.some((i) => i.id === selection.id)) {
            expandIds([p.id, t.id])
            return
          }
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection, projects])

  const collapseAll = () => collapseIds(allIds)
  const expandAll = () => expandIds(allIds)

  const isSel = (kind: NavSelection['kind'], id?: string) => {
    if (selection.kind !== kind) return false
    if (
      kind === 'home' ||
      kind === 'updates' ||
      kind === 'schematic' ||
      kind === 'pipeline' ||
      kind === 'calendar' ||
      kind === 'timeline' ||
      kind === 'settings' ||
      kind === 'workspace-settings' ||
      kind === 'properties-editor' ||
      kind === 'workspaces' ||
      kind === 'notes' ||
      kind === 'lessons' ||
      kind === 'sals' ||
      kind === 'accounts' ||
      kind === 'projects' ||
      kind === 'archive' ||
      kind === 'new-project'
    ) {
      return true
    }
    return 'id' in selection && selection.id === id
  }

  const selectAndToggle = (kind: 'project' | 'tema', id: string) => {
    onSelect({ kind, id })
    toggle(id)
  }

  const allowDrop = (e: DragEvent) => {
    const types = Array.from(e.dataTransfer.types)
    if (types.includes(DND_MIME) || types.includes('text/plain')) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
    }
  }

  const onDropProject = (e: DragEvent, projectId: string) => {
    e.preventDefault()
    e.stopPropagation()
    setDropTarget(null)
    const payload = readPayload(e)
    if (!payload) return
    if (payload.kind === 'tema') onMoveTema?.(payload.id, projectId)
    if (payload.kind === 'item') onMoveItem?.(payload.id, projectId, null)
  }

  const onDropTema = (e: DragEvent, projectId: string, temaId: string) => {
    e.preventDefault()
    e.stopPropagation()
    setDropTarget(null)
    const payload = readPayload(e)
    if (!payload || payload.kind !== 'item') return
    onMoveItem?.(payload.id, projectId, temaId)
  }

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-leading">
          <button
            type="button"
            className={`ghost brand-home ${isSel('home') ? 'active' : ''}`}
            onClick={() => onSelect({ kind: 'home' })}
            title={t('nav.brandHome')}
            aria-label={t('nav.home')}
          >
            <BrandMark />
          </button>
          {onToggleCollapse ? (
            <button
              type="button"
              className="nav-icon-btn"
              onClick={onToggleCollapse}
              title="Hide sidebar"
              aria-label="Hide sidebar"
            >
              <IconSidebarToggle />
            </button>
          ) : null}
          {showMultiPick ? (
            <select
              className="brand-workspace-select"
              value={activeWorkspaceId ?? workspaces[0]?.id ?? ''}
              disabled={workspaceBusy}
              aria-label={t('nav.workspacePick')}
              title={t('nav.workspacePick')}
              onChange={(e) => {
                const id = e.target.value
                if (id === WORKSPACE_PICK_NEW) {
                  onCreateWorkspace?.()
                  e.target.value =
                    activeWorkspaceId ?? workspaces[0]?.id ?? ''
                  return
                }
                if (id) onSwitchWorkspace?.(id)
              }}
            >
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
              {onCreateWorkspace ? (
                <option value={WORKSPACE_PICK_NEW}>
                  {t('nav.workspaceAdd')}
                </option>
              ) : null}
            </select>
          ) : null}
        </div>
        <div className="brand-nav">
          {updateAvailableVersion ? (
            <button
              type="button"
              className="nav-icon-btn update-available-btn"
              onClick={onUpdateAvailableClick}
              title={`Update available: v${updateAvailableVersion}`}
              aria-label={`Update available: version ${updateAvailableVersion}`}
            >
              <IconUpdateAvailable />
            </button>
          ) : null}
          <button
            type="button"
            className={`nav-icon-btn ${
              selection.kind === 'properties-editor' ? 'active' : ''
            }`}
            onClick={() => onSelect({ kind: 'properties-editor' })}
            title={t('nav.propertiesEditor')}
            aria-label={t('nav.propertiesEditor')}
          >
            <IconPropertiesEditor />
          </button>
          <button
            type="button"
            className={`nav-icon-btn ${
              selection.kind === 'workspace-settings' ? 'active' : ''
            }`}
            onClick={() => onSelect({ kind: 'workspace-settings' })}
            title={t('nav.workspaceSettings')}
            aria-label={t('nav.workspaceSettings')}
          >
            <IconWorkspaceSettings />
          </button>
          <button
            type="button"
            className={`nav-icon-btn ${selection.kind === 'settings' ? 'active' : ''}`}
            onClick={() => onSelect({ kind: 'settings' })}
            title={t('nav.settings')}
            aria-label={t('nav.settings')}
          data-tour="nav-settings"
          >
            <IconSettings />
          </button>
        </div>
      </div>

      {workspaceSettings.show_time_tracking ? (
        <div className="sidebar-timer">
          <ShellTimer
            variant="row"
            handlesConflicts
            onChanged={onTimerChanged}
            onFlash={onFlash}
            onOpenItem={(id) => onSelect({ kind: 'item', id })}
            onOpenTema={(id) => onSelect({ kind: 'tema', id })}
          />
        </div>
      ) : null}

      <div
        className={`sidebar-nav-grid${coreOnly ? ' core-only' : ''}`}
        role="navigation"
        aria-label="Primary"
      >
        {/*
          3×3 Home shortcuts
          Additional (grey if off): Time | Pipeline | Calendar / Learn | … / Account | …
          Core (always on, bottom-right 2×2): SAL | Notes / Projects (cube) | Pickup
        */}
        {!coreOnly ? (
          <button            type="button"            className={`side-icon-btn ${              selection.kind === 'timeline' ? 'active' : ''            }${showTimeNav ? '' : ' nav-tile-disabled'}`}            onClick={() => onSelect({ kind: 'timeline' })}            disabled={!showTimeNav}            title={t('nav.time')}            aria-label={t('nav.time')}            data-tour="nav-time"          >            <IconTimeline />          </button>
        ) : null}
        {!coreOnly ? (
          <button            type="button"            className={`side-icon-btn ${              selection.kind === 'pipeline' ? 'active' : ''            }${workspaceSettings.nav_pipeline ? '' : ' nav-tile-disabled'}`}            onClick={() => onSelect({ kind: 'pipeline' })}            disabled={!workspaceSettings.nav_pipeline}            title={t('nav.pipeline')}            aria-label={t('nav.pipeline')}            data-tour="nav-pipeline"          >            <IconPipeline />          </button>
        ) : null}
        {!coreOnly ? (
          <button            type="button"            className={`side-icon-btn ${              selection.kind === 'calendar' ? 'active' : ''            }${workspaceSettings.nav_calendar ? '' : ' nav-tile-disabled'}`}            onClick={() => onSelect({ kind: 'calendar' })}            disabled={!workspaceSettings.nav_calendar}            title={t('nav.calendar')}            aria-label={t('nav.calendar')}            data-tour="nav-calendar"          >            <IconCalendar />          </button>
        ) : null}
        {!coreOnly ? (
          <button            type="button"            className={`side-icon-btn ${              selection.kind === 'lessons' || selection.kind === 'lesson'                ? 'active'                : ''            }${workspaceSettings.nav_learn ? '' : ' nav-tile-disabled'}`}            onClick={() => onSelect({ kind: 'lessons' })}            disabled={!workspaceSettings.nav_learn}            title={              lessonsCount                ? `${t('nav.learn')} · ${lessonsCount}`                : t('nav.learn')            }            aria-label={              lessonsCount                ? `${t('nav.learn')}, ${lessonsCount}`                : t('nav.learn')            }            data-tour="nav-learn"          >            <IconBook />          </button>
        ) : null}
        <button
          type="button"
          className={`side-icon-btn ${
            selection.kind === 'sals' || selection.kind === 'sal' ? 'active' : ''
          }`}
          onClick={() =>
            onOpenTodaySal ? onOpenTodaySal() : onSelect({ kind: 'sals' })
          }
          title={t('nav.sal')}
          aria-label={t('nav.sal')}
          data-tour="nav-sal"
        >
          <IconSal />
        </button>
        <button
          type="button"
          className={`side-icon-btn ${
            selection.kind === 'notes' || selection.kind === 'note'
              ? 'active'
              : ''
          }`}
          onClick={() => onOpenNotes?.()}
          disabled={!onOpenNotes}
          title={t('nav.notes')}
          aria-label={t('nav.notes')}
          data-tour="nav-notes"
        >
          <IconPenLine />
        </button>
        {!coreOnly ? (
          <button            type="button"            className={`side-icon-btn ${              selection.kind === 'accounts' || selection.kind === 'account'                ? 'active'                : ''            }${showAccountsNav ? '' : ' nav-tile-disabled'}`}            onClick={() => onSelect({ kind: 'accounts' })}            disabled={!showAccountsNav}            title={t('nav.accounts')}            aria-label={t('nav.accounts')}          >            <IconAccount />          </button>
        ) : null}
        <button
          type="button"
          className={`side-icon-btn ${
            selection.kind === 'projects' ? 'active' : ''
          }`}
          onClick={() => onSelect({ kind: 'projects' })}
          title={t('nav.projects')}
          aria-label={t('nav.projects')}
          data-tour="nav-projects"
        >
          <IconProject />
        </button>
        <button
          type="button"
          className={`side-icon-btn ${isSel('schematic') ? 'active' : ''}`}
          onClick={() => onSelect({ kind: 'schematic' })}
          title={t('nav.pickup')}
          aria-label={t('nav.pickup')}
          data-tour="nav-pickup"
        >
          <IconPickup />
        </button>
      </div>

      <div className="sidebar-toolbar">
            <button
              type="button"
              className={`sidebar-label sidebar-label-btn${
                selection.kind === 'projects' ? ' active' : ''
              }`}
              onClick={() => onSelect({ kind: 'projects' })}
              title={t('nav.projects')}
            >
              {t('project.sidebarLabel')}
            </button>
            <div className="toolbar-actions">
              <button
                type="button"
                className="ghost tiny-icon"
                onClick={collapseAll}
                title="Collapse all"
                aria-label="Collapse all"
              >
                <IconCollapse className="toolbar-icon" />
              </button>
              <button
                type="button"
                className="ghost tiny-icon"
                onClick={expandAll}
                title="Expand all"
                aria-label="Expand all"
              >
                <IconExpand className="toolbar-icon" />
              </button>
              <button
                type="button"
                className={`ghost add-action sidebar-add-project tiny-icon${
                  selection.kind === 'new-project' ? ' active' : ''
                }`}
                onClick={() => onCreateProject()}
                title={t('project.new')}
                aria-label={t('project.new')}
              >
                <IconPlus className="toolbar-icon" />
              </button>
            </div>
          </div>

          <nav className="tree">
            {projects.length === 0 && (
              <p className="empty-hint">
                {accountsEnabled
                  ? t('project.emptyHint')
                  : t('project.emptyHintNoAccount')}
              </p>
            )}
            {hotProjects.length > 0 && (
              <div className="tree-account-group tree-hot-group">
                <div className="tree-account-heading tree-hot-heading">
                  <IconHotFlame className="kind-icon tree-account-heading-icon" />
                  <span className="tree-account-heading-label">Hot</span>
                </div>
                {hotProjects.map((project) => (
                  <ProjectBranch
                    key={`hot-${project.id}`}
                    project={project}
                    hot
                    expanded={expanded}
                    toggle={toggle}
                    isSel={isSel}
                    selectAndToggle={selectAndToggle}
                    dropTarget={dropTarget}
                    setDropTarget={setDropTarget}
                    allowDrop={allowDrop}
                    onDropProject={onDropProject}
                    onDropTema={onDropTema}
                    onSelect={onSelect}
                    onCreateTema={onCreateTema}
                    onCreateItem={onCreateItem}
                  />
                ))}
              </div>
            )}
            {accountGroups.map((group) => (
              <div key={group.id} className="tree-account-group">
                <div
                  className="tree-account-heading"
                  style={
                    {
                      ['--account-color']: group.color,
                    } as CSSProperties
                  }
                >
                  <span
                    className="tree-account-dot"
                    style={{ background: group.color }}
                    aria-hidden
                  />
                  <IconAccount className="kind-icon tree-account-heading-icon" />
                  <span className="tree-account-heading-label">
                    {group.name}
                  </span>
                </div>
                {group.projects.map((project) => (
                  <ProjectBranch
                    key={project.id}
                    project={project}
                    expanded={expanded}
                    toggle={toggle}
                    isSel={isSel}
                    selectAndToggle={selectAndToggle}
                    dropTarget={dropTarget}
                    setDropTarget={setDropTarget}
                    allowDrop={allowDrop}
                    onDropProject={onDropProject}
                    onDropTema={onDropTema}
                    onSelect={onSelect}
                    onCreateTema={onCreateTema}
                    onCreateItem={onCreateItem}
                  />
                ))}
              </div>
            ))}
            {unassignedNonHot.length > 0 && (
              <div className="tree-account-group">
                {accountsEnabled ? (
                  <div className="tree-account-heading">
                    <IconProject className="kind-icon tree-account-heading-icon" />
                    <span className="tree-account-heading-label">No account</span>
                  </div>
                ) : null}
                {unassignedNonHot.map((project) => (
                  <ProjectBranch
                    key={project.id}
                    project={project}
                    expanded={expanded}
                    toggle={toggle}
                    isSel={isSel}
                    selectAndToggle={selectAndToggle}
                    dropTarget={dropTarget}
                    setDropTarget={setDropTarget}
                    allowDrop={allowDrop}
                    onDropProject={onDropProject}
                    onDropTema={onDropTema}
                    onSelect={onSelect}
                    onCreateTema={onCreateTema}
                    onCreateItem={onCreateItem}
                  />
                ))}
              </div>
            )}
            <button
              type="button"
              className={`tree-archive-link ${isSel('archive') ? 'active' : ''}`}
              onClick={() => onSelect({ kind: 'archive' })}
            >
              Archive
            </button>
          </nav>
      <LiveCopyIndicator
        onOpen={() => onSelect({ kind: 'workspace-settings' })}
      />
    </aside>
  )
}
