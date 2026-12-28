import { MultiPicklist } from './MultiPicklist'
import { acceptInProject, dragItemInProject, draggedItemId } from '../lib/dnd'
import { useMemo, useState, type CSSProperties , type DragEvent } from 'react'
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
import {
  countProjectSectionData,
  getWorkspaceEntityConfig,
  type ProjectSectionKey,
} from '../db/queries'
import { ConfirmDialog } from './ConfirmDialog'
import {
  isOpenItemStatus,
  isTemaListPriorityActive,
  temaStatusRowClass,
} from '../lib/itemStatus'
import { compareTemiInProject, sortListedItems } from '../lib/itemSort'
import {
  IconClock,
  IconPlus,
  IconManual,
  IconProject,
  IconQuickItems,
  IconTema,
  IconArchive,
  IconTrash,
  IconTreeCollapsed,
  IconTreeExpanded,
} from './KindIcons'
import { EntityLinksSection } from './EntityLinksSection'
import { ItemListSortControls } from './ItemListSortControls'
import { NotesEditor } from './NotesEditor'
import { PaneBackNav } from './PaneBackNav'
import { ProjectDocumentsSection } from './ProjectDocumentsSection'
import { ListPriorityMark } from './PriorityMark'
import { StatusMark } from './StatusMark'
import { TitleInput } from './TitleInput'
import { tr } from '../lib/i18n/tr'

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
  /** Drop of an Item on a Topic, or on Quick Items (`temaId` null). */
  onMoveItem: (itemId: string, projectId: string, temaId: string | null) => void
  onOpenTema: (id: string) => void
  onCreateTema: () => void
  onCreateItem: (temaId: string | null) => void
  onDelete?: () => void
  onArchive?: () => void
  onOpenManual: () => void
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
  onMoveItem,
  onOpenTema,
  onCreateTema,
  onCreateItem,
  onDelete,
  onArchive,
  onOpenManual,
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
  const projectTrackedMs = sumTrackedMsForProject(project.id)
  /** A section about to be turned off while it holds saved data. */
  const [hiding, setHiding] = useState<{
    key: ProjectSectionKey
    label: string
    count: number
  } | null>(null)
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

  /** Topic id, or 'quick', under the pointer while one of its Items is dragged. */
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const dropZone = (key: string, temaId: string | null) => ({
    onDragOver: (e: DragEvent) => {
      if (acceptInProject(e, project.id)) setDropTarget(key)
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null))
        setDropTarget(null)
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      setDropTarget(null)
      const itemId = draggedItemId(e)
      if (itemId) onMoveItem(itemId, project.id, temaId)
    },
  })

  return (
    <div
      className="pane project-pane"
      style={account?.color ? ({ ['--c']: account.color } as CSSProperties) : undefined}
    >
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Project')}
            help="project"
            kindIcon={
              <IconProject className="kind-icon" />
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
            aria-label={tr('Project name')}
            onChange={onNameChange}
          />
        </div>
        <div className="pane-actions">
          {onToggleHot ? (
            <button
              type="button"
              className={`ghost hot-toggle ${project.hot ? 'on' : ''}`}
              title={project.hot ? tr('Unmark HOT') : tr('Mark HOT')}
              aria-label={project.hot ? tr('Unmark HOT') : tr('Mark HOT')}
              aria-pressed={project.hot}
              onClick={onToggleHot}
            >{tr('HOT')}</button>
          ) : null}
          {project.archived
            ? onUnarchive && (
                <button type="button" className="ghost" onClick={onUnarchive}>{tr('Unarchive')}</button>
              )
            : onArchive && (
                <button
                  type="button"
                  className="ghost icon-action"
                  title={tr('Archive')}
                  aria-label={tr('Archive')}
                  onClick={onArchive}
                >
                  <IconArchive className="kind-icon" />
                </button>
              )}
          {onDelete ? (
            <button
              type="button"
              className="ghost danger icon-action"
              title={tr('Delete')}
              aria-label={tr('Delete')}
              onClick={onDelete}
            >
              <IconTrash className="kind-icon" />
            </button>
          ) : null}
        </div>
      </header>

      <div className="tracked-row">
        {showTimeTrackingUi ? (
          <div className="project-tracked" title={tr('Tracked time')}>
            <IconClock className="kind-icon" />
            <span className="tracked-total" aria-label={tr('Tracked time')}>
              {formatTrackedDuration(projectTrackedMs)}
            </span>
          </div>
        ) : null}
        <button type="button" className="manual-open" onClick={onOpenManual}>
          <IconManual className="kind-icon" />{tr('Knowledge')}</button>
      </div>

      <div className="meta-row meta-row-edit">
        {accountsEnabled ? (
          <label className="inline-field">
            <span>{tr('Account')}</span>
            <select
              value={project.account_id ?? ''}
              aria-label={tr('Project account')}
              onChange={(e) =>
                onAccountChange(e.target.value ? e.target.value : null)
              }
            >
              <option value="">{tr('— None —')}</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="inline-field">
          <span>{tr('Start')}</span>
          <input
            type="date"
            value={project.start_date ? project.start_date.slice(0, 10) : ''}
            onChange={(e) => onStartDateChange(e.target.value)}
          />
        </label>
        {onSectionFlagsChange ? (
          <MultiPicklist
            label={tr('Additional features')}
            options={[
              { key: 'project_urls' as const, label: tr('URLs'), on: showUrls },
              {
                key: 'project_local_paths' as const,
                label: tr('Local paths'),
                on: showLocalPaths,
              },
              {
                key: 'project_documents' as const,
                label: tr('Documents'),
                on: showDocuments,
              },
            ]}
            onToggle={(key, on) => {
              const count = on ? 0 : countProjectSectionData(project.id, key)
              if (count === 0) {
                onSectionFlagsChange({ [key]: on })
                return
              }
              const label = {
                project_urls: tr('URLs'),
                project_local_paths: tr('Local paths'),
                project_documents: tr('Documents'),
              }[key]
              setHiding({ key, label, count })
              return false
            }}
          />
        ) : null}
      </div>

      {hiding ? (
        <ConfirmDialog
          title={tr('Turn off {0}?', hiding.label)}
          message={tr('This project has saved data that will be hidden ({0}). Nothing is deleted: turn it back on to see it again.', hiding.count)}
          confirmLabel={tr('Turn off')}
          danger={false}
          onCancel={() => setHiding(null)}
          onConfirm={() => {
            onSectionFlagsChange?.({ [hiding.key]: false })
            setHiding(null)
          }}
        />
      ) : null}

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
        <span>{tr('Notes')}</span>
        <NotesEditor
          key={project.id}
          value={project.summary}
          rows={3}
          aria-label={tr('Project notes')}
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
          <h2>{tr('Topics')}</h2>
          <button type="button" className="add-action" onClick={onCreateTema}>
            <IconPlus className="kind-icon" />{tr('Topic')}</button>
        </div>

        {temi.length === 0 && (
          <p className="empty-hint">{tr('No topics yet. Create one to group Items.')}</p>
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
                className={`moc-tema ${temaStatusRowClass(tema.items)} ${dropTarget === tema.id ? 'drop-target' : ''}`.trim()}
                {...dropZone(tema.id, tema.id)}
              >
                <div className="moc-tema-row">
                  <button
                    type="button"
                    className="ghost tiny twisty"
                    title={itemsOpen ? tr('Collapse') : tr('Expand')}
                    aria-expanded={itemsOpen}
                    aria-label={
                      itemsOpen
                        ? tr('Collapse Items in {0}', tema.title)
                        : tr('Expand Items in {0}', tema.title)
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
                      {tema.items.length === 1 ? tr('item') : tr('items')} · {open}{tr(' open')}{showTimeTrackingUi
                        ? tr(' · tracked {0}', formatTrackedDuration(temaMs))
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
                          draggable
                          onDragStart={(e) => dragItemInProject(e, item.id, project.id)}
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
                        <IconPlus className="kind-icon" />{tr('Item in this topic')}</button>
                    </li>
                  </ul>
                ) : null}
              </li>
            )
          })}
        </ul>
      </section>

      <section
        className={`moc-section ${dropTarget === 'quick' ? 'drop-target' : ''}`.trim()}
        {...dropZone('quick', null)}
      >
        <div className="section-head">
          <h2 className="section-head-title">
            <IconQuickItems className="kind-icon" />{tr('Quick Items')}</h2>
          <button
            type="button"
            className="ghost add-action"
            onClick={() => onCreateItem(null)}
          >
            <IconPlus className="kind-icon" />{tr('Quick Item')}</button>
        </div>
        {sortedLooseItems.length === 0 ? (
          <p className="empty-hint">{tr('No Quick Items outside topics.')}</p>
        ) : (
          <ul className="moc-items flat">
            {sortedLooseItems.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  draggable
                  onDragStart={(e) => dragItemInProject(e, item.id, project.id)}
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
          </ul>
        )}
      </section>
    </div>
  )
}
