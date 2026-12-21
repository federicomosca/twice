import { useMemo, useState, type CSSProperties } from 'react'
import type {
  Account,
  Item,
  Project,
  Tema,
} from '../db/types'
import {
  formatTrackedDuration,
  sumTrackedMsForProject,
  sumTrackedMsForTema,
} from '../db/timeAndActivity'
import type { ItemListSortPref } from '../lib/itemListSortPref'
import type { ProjectConfig } from '../lib/projectConfig'
import { getWorkspaceEntityConfig } from '../db/queries'
import {
  isOpenItemStatus,
  isTemaListPriorityActive,
  temaStatusRowClass,
} from '../lib/itemStatus'
import { compareTemiInProject, sortListedItems } from '../lib/itemSort'
import {
  IconHotFlame,
  IconPlus,
  IconProject,
  IconQuickItems,
  IconTema,
  IconTrash,
  IconTreeCollapsed,
  IconTreeExpanded,
} from './KindIcons'
import { EntityLinksSection } from './EntityLinksSection'
import { ItemListSortControls } from './ItemListSortControls'
import { NotesEditor } from './NotesEditor'
import { PaneBackNav } from './PaneBackNav'
import { ProjectDocumentsSection } from './ProjectDocumentsSection'
import { SettingsChipGroup } from './SettingsChips'
import { ListPriorityMark } from './PriorityMark'
import { StatusMark } from './StatusMark'
import { TitleInput } from './TitleInput'

type Props = {
  project: Project
  account: Account | null
  accounts: Account[]
  temi: Array<Tema & { items: Item[] }>
  looseItems: Item[]
  itemSort: ItemListSortPref
  onItemSortChange: (next: ItemListSortPref) => void
  onBack: () => void
  backLabel?: string
  onOpenAccount?: () => void
  onOpenItem: (id: string) => void
  onOpenTema: (id: string) => void
  onCreateTema: () => void
  onCreateItem: (temaId: string | null) => void
  onDelete?: () => void
  onExport: () => void
  onArchive?: () => void
  onUnarchive?: () => void
  onToggleHot?: () => void
  projectConfig: ProjectConfig
  onNameChange: (name: string) => void
  onNotesChange: (summary: string) => void
  onStartDateChange: (startDate: string) => void
  /** null clears Account. */
  onAccountChange: (accountId: string | null) => void
  /** When false, hide tracked totals (workspace settings). */
  showTimeTrackingUi?: boolean
  /** When false, hide Account field (solo workspace). */
  accountsEnabled?: boolean
  /** Vault settings: show URLs on the project page. */
  showUrls?: boolean
  /** Vault settings: show local paths on the project page. */
  showLocalPaths?: boolean
  /** Vault settings: show documents on the project page. */
  showDocuments?: boolean
  /** Per-project overlays for URLs / paths / documents. */
  onSectionFlagsChange?: (patch: {
    project_urls?: boolean
    project_local_paths?: boolean
    project_documents?: boolean
  }) => void
  linksTick?: number
  onLinksChanged?: () => void
  onFlash?: (message: string) => void
}

function Chevron({ open }: { open: boolean }) {
  const Icon = open ? IconTreeExpanded : IconTreeCollapsed
  return <Icon className={`chevron kind-icon ${open ? 'open' : ''}`} />
}

export function ProjectView({
  project,
  account,
  accounts,
  temi,
  looseItems,
  itemSort,
  onItemSortChange,
  onBack,
  backLabel = 'Home',
  onOpenAccount,
  onOpenItem,
  onOpenTema,
  onCreateTema,
  onCreateItem,
  onDelete,
  onExport,
  onArchive,
  onUnarchive,
  onToggleHot,
  onNameChange,
  onNotesChange,
  onStartDateChange,
  onAccountChange,
  showTimeTrackingUi = true,
  accountsEnabled = true,
  showUrls = true,
  showLocalPaths = true,
  showDocuments = true,
  onSectionFlagsChange,
  linksTick,
  onLinksChanged,
  onFlash,
}: Props) {
  const openCount = [...temi.flatMap((t) => t.items), ...looseItems].filter(
    (i) => isOpenItemStatus(i.status),
  ).length
  const projectTrackedMs = sumTrackedMsForProject(project.id)
  const temaPriorityEnabled = getWorkspaceEntityConfig().tema_priority
  /** Temi with ≥1 todo first; items use Pickup order when sorting by status. */
  const sortedTemi = useMemo(() => {
    return [...temi]
      .map((tema) => ({
        ...tema,
        items: sortListedItems(
          tema.items,
          itemSort.field,
          itemSort.dir,
          () => tema.stage,
        ),
      }))
      .sort(compareTemiInProject)
  }, [temi, itemSort])
  const sortedLooseItems = useMemo(
    () => sortListedItems(looseItems, itemSort.field, itemSort.dir),
    [looseItems, itemSort],
  )
  /** Expanded tema ids — all collapsed by default. */
  const [expandedTemi, setExpandedTemi] = useState<Record<string, boolean>>({})

  const temaExpanded = (id: string) => expandedTemi[id] === true

  const toggleTema = (id: string) => {
    setExpandedTemi((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  return (
    <div
      className="pane project-pane"
      style={account?.color ? ({ ['--c']: account.color } as CSSProperties) : undefined}
    >
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind="Project"
            kindIcon={
              project.hot ? (
                <IconHotFlame className="kind-icon" />
              ) : (
                <IconProject className="kind-icon" />
              )
            }
            backLabel={backLabel}
            onBack={onBack}
            crumbs={
              account && onOpenAccount
                ? [{ label: account.name, onClick: onOpenAccount }]
                : []
            }
          />
          <TitleInput
            value={project.name}
            aria-label="Project name"
            onChange={onNameChange}
          />
        </div>
        <div className="pane-actions">
          {onToggleHot ? (
            <button
              type="button"
              className={`ghost hot-toggle ${project.hot ? 'on' : ''}`}
              title={project.hot ? 'Unmark Hot' : 'Mark Hot'}
              aria-label={project.hot ? 'Unmark Hot' : 'Mark Hot'}
              aria-pressed={project.hot}
              onClick={onToggleHot}
            >
              <IconHotFlame className="kind-icon" />
            </button>
          ) : null}
          <button type="button" className="ghost" onClick={onExport}>
            Export Markdown
          </button>
          {project.archived
            ? onUnarchive && (
                <button type="button" className="ghost" onClick={onUnarchive}>
                  Unarchive
                </button>
              )
            : onArchive && (
                <button type="button" className="ghost" onClick={onArchive}>
                  Archive
                </button>
              )}
          {onDelete ? (
            <button
              type="button"
              className="ghost danger icon-action"
              title="Delete"
              aria-label="Delete"
              onClick={onDelete}
            >
              <IconTrash className="kind-icon" />
            </button>
          ) : null}
        </div>
      </header>

      <div className="project-stats">
        <div className="project-stat">
          <b>{temi.length}</b>
          <span>{temi.length === 1 ? 'Tema' : 'Temi'}</span>
        </div>
        <div className="project-stat">
          <b>{openCount}</b>
          <span>open</span>
        </div>
        {showTimeTrackingUi ? (
          <div className="project-stat">
            <b className="tracked-total">{formatTrackedDuration(projectTrackedMs)}</b>
            <span>tracked</span>
          </div>
        ) : null}
      </div>

      <div className="meta-row meta-row-edit">
        {accountsEnabled ? (
          <label className="inline-field">
            <span>Account</span>
            <select
              value={project.account_id ?? ''}
              aria-label="Project account"
              onChange={(e) =>
                onAccountChange(e.target.value ? e.target.value : null)
              }
            >
              <option value="">— None —</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="inline-field">
          <span>Start</span>
          <input
            type="date"
            value={project.start_date ? project.start_date.slice(0, 10) : ''}
            onChange={(e) => onStartDateChange(e.target.value)}
          />
        </label>
        {onSectionFlagsChange
          ? (
              [
                {
                  key: 'project_urls' as const,
                  label: 'URLs',
                  value: showUrls,
                },
                {
                  key: 'project_local_paths' as const,
                  label: 'Local paths',
                  value: showLocalPaths,
                },
                {
                  key: 'project_documents' as const,
                  label: 'Documents',
                  value: showDocuments,
                },
              ] as const
            ).map((row) => (
              <div key={row.key} className="inline-field project-flag-inline">
                <span>{row.label}</span>
                <SettingsChipGroup
                  label={row.label}
                  value={row.value}
                  onChange={(on) => onSectionFlagsChange({ [row.key]: on })}
                  options={
                    [
                      { value: true, label: 'On' },
                      { value: false, label: 'Off' },
                    ] as const
                  }
                />
              </div>
            ))
          : null}
      </div>

      <EntityLinksSection
        ownerKind="project"
        ownerId={project.id}
        tick={linksTick}
        onChanged={onLinksChanged}
        onFlash={onFlash}
        showUrls={showUrls}
        showLocalPaths={showLocalPaths}
      />

      <label className="summary-field">
        <span>Notes</span>
        <NotesEditor
          value={project.summary}
          rows={3}
          placeholder="Project notes…"
          aria-label="Project notes"
          onChange={onNotesChange}
        />
      </label>

      {showDocuments ? (
        <ProjectDocumentsSection
          projectId={project.id}
          tick={linksTick}
          onChanged={onLinksChanged}
          onFlash={onFlash}
        />
      ) : null}

      <div className="item-list-sort-bar">
        <ItemListSortControls value={itemSort} onChange={onItemSortChange} />
      </div>

      <section className="moc-section">
        <div className="section-head">
          <h2>Temi</h2>
          <button type="button" className="add-action" onClick={onCreateTema}>
            <IconPlus className="kind-icon" />
            Tema
          </button>
        </div>

        {temi.length === 0 && (
          <p className="empty-hint">No temi yet. Create one to group items.</p>
        )}

        <ul className="moc-list">
          {sortedTemi.map((tema) => {
            const open = tema.items.filter((i) =>
              isOpenItemStatus(i.status),
            ).length
            const temaMs = sumTrackedMsForTema(tema.id)
            const itemsOpen = temaExpanded(tema.id)
            return (
              <li
                key={tema.id}
                className={`moc-tema ${temaStatusRowClass(tema.items)}`.trim()}
              >
                <div className="moc-tema-row">
                  <button
                    type="button"
                    className="ghost tiny twisty"
                    title={itemsOpen ? 'Collapse' : 'Expand'}
                    aria-expanded={itemsOpen}
                    aria-label={
                      itemsOpen
                        ? `Collapse items in ${tema.title}`
                        : `Expand items in ${tema.title}`
                    }
                    onClick={() => toggleTema(tema.id)}
                  >
                    <Chevron open={itemsOpen} />
                  </button>
                  <button
                    type="button"
                    className="moc-cluster"
                    onClick={() => onOpenTema(tema.id)}
                  >
                    <strong>
                      <IconTema className="kind-icon" />
                      <ListPriorityMark
                        priority={tema.priority}
                        enabled={temaPriorityEnabled}
                        active={isTemaListPriorityActive(tema.items)}
                      />
                      {tema.title}
                    </strong>
                    <span>
                      {tema.items.length}{' '}
                      {tema.items.length === 1 ? 'item' : 'items'} · {open} open
                      {showTimeTrackingUi
                        ? ` · tracked ${formatTrackedDuration(temaMs)}`
                        : ''}
                    </span>
                  </button>
                </div>
                {itemsOpen ? (
                  <ul className="moc-items">
                    {tema.items.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onOpenItem(item.id)}
                        >
                          <StatusMark
                            status={item.status}
                            toRelease={item.to_release}
                            stage={item.stage}
                          />
                          {item.title}
                        </button>
                      </li>
                    ))}
                    <li>
                      <button
                        type="button"
                        className="add-inline add-action"
                        onClick={() => onCreateItem(tema.id)}
                      >
                        <IconPlus className="kind-icon" />
                        item in this tema
                      </button>
                    </li>
                  </ul>
                ) : null}
              </li>
            )
          })}
        </ul>
      </section>

      <section className="moc-section">
        <div className="section-head">
          <h2 className="section-head-title">
            <IconQuickItems className="kind-icon" />
            Quick Items
          </h2>
          <button
            type="button"
            className="ghost add-action"
            onClick={() => onCreateItem(null)}
          >
            <IconPlus className="kind-icon" />
            Quick Item
          </button>
        </div>
        {sortedLooseItems.length === 0 ? (
          <p className="empty-hint">No Quick Items outside temi.</p>
        ) : (
          <ul className="moc-items flat">
            {sortedLooseItems.map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => onOpenItem(item.id)}>
                  <StatusMark
                    status={item.status}
                    toRelease={item.to_release}
                    stage={item.stage}
                  />
                  {item.title}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
