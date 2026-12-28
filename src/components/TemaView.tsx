import { acceptInProject, dragItemInProject, draggedItemId } from '../lib/dnd'
import { useState, useLayoutEffect, useRef } from 'react'
import type { Account, Item, Project, Tema } from '../db/types'
import { getProjectConfig, getWorkspaceEntityConfig } from '../db/queries'
import {
  formatTrackedDuration,
  sumTrackedMsForTema,
} from '../db/timeAndActivity'
import { formatDateTime } from '../lib/formatDate'
import {
  isTemaListPriorityActive,
  TEMA_STATUS_GROUP_ORDER,
  temaStatusIconClass,
} from '../lib/itemStatus'
import { moveInOrder, sortListedItems } from '../lib/itemSort'
import type { ItemListSortPref } from '../lib/itemListSortPref'
import { optionLabel } from '../lib/projectConfig'
import {
  loadTemaNotesOpenPref,
  saveTemaNotesOpenPref,
} from '../lib/temaNotesOpenPref'
import { linkSections } from '../db/linkSections'
import { manualPagesCiting } from '../db/manual'
import { EntityDocuments } from './EntityDocuments'
import { EntityFeatures } from './EntityFeatures'
import { EntityLinksSection } from './EntityLinksSection'
import { ItemListSortControls } from './ItemListSortControls'
import { CustomOptionRadios } from './CustomOptionRadios'
import { TemaTypeIcon } from './ItemTypeTag'
import {
  IconManual,
  IconPlus,
  IconTema,
  IconTimeline,
  IconTrash,
  IconTreeCollapsed,
  IconTreeExpanded,
} from './KindIcons'
import { NotesEditor } from './NotesEditor'
import { PaneBackNav } from './PaneBackNav'
import { PriorityMark } from './PriorityMark'
import { StatusMark } from './StatusMark'
import { DashboardToggle, TeamRows } from './TeamRows'
import { TimeTracker } from './TimeTracker'
import { TitleInput } from './TitleInput'
import { CalendarDateFields } from './CalendarDateFields'
import { tr } from '../lib/i18n/tr'

type Props = {
  tema: Tema
  project: Project
  account: Account | null
  items: Item[]
  itemSort: ItemListSortPref
  onItemSortChange: (next: ItemListSortPref) => void
  onBack: () => void
  backLabel?: string
  onOpenAccount?: () => void
  onOpenProject: () => void
  onOpenItem: (id: string) => void
  /** Open the Knowledge of the project on this area. */
  onOpenManual: (pageId: string) => void
  onAddToManual: () => void
  /** Drop of one of these Items on another status group. */
  onItemStatusChange: (itemId: string, status: Item['status']) => void
  /** Drop inside a status group: the group's Items in their new order. */
  onItemReorder: (ids: string[]) => void
  onCreateItem: () => void
  onDelete?: () => void
  onChange: (
    patch: Partial<
      Pick<Tema, 'title' | 'notes' | 'stage' | 'tema_type' | 'due_at' | 'priority' | 'dashboard_hidden'>
    >,
  ) => void
  onTimeChanged?: () => void
  showTimeTrackingUi?: boolean
  linksTick?: number
  onLinksChanged?: () => void
  onFlash?: (message: string) => void
}

export function TemaView({
  tema,
  project,
  account,
  items,
  itemSort,
  onItemSortChange,
  onBack,
  backLabel = tr('Project'),
  onOpenAccount,
  onOpenProject,
  onOpenManual,
  onAddToManual,
  onOpenItem,
  onItemStatusChange,
  onItemReorder,
  onCreateItem,
  onDelete,
  onChange,
  onTimeChanged,
  showTimeTrackingUi = true,
  linksTick,
  onLinksChanged,
  onFlash,
}: Props) {
  const [notesOpen, setNotesOpen] = useState(loadTemaNotesOpenPref)
  const temaCfg = getProjectConfig(project)
  const entity = getWorkspaceEntityConfig()
  const stageOpts = temaCfg.stages
  const typeOpts = temaCfg.item_types.filter((t) => t.id !== 'mixed')
  const showTemaPriority =
    entity.tema_priority && isTemaListPriorityActive(items)
  const trackedMs = sumTrackedMsForTema(tema.id)
  const statusOpts = temaCfg.statuses
  const groups = TEMA_STATUS_GROUP_ORDER.map((status) => {
    const opt = statusOpts.find((s) => s.id === status)
    return {
      status,
      label: opt
        ? optionLabel(opt, status)
        : status === 'in_progress'
          ? tr('In progress')
          : status === 'todo'
            ? tr('To do')
            : status === 'suspended'
              ? tr('Suspended')
              : tr('Done'),
    }
  })

  /** While an Item is dragged, empty groups show up as targets too. */
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dropStatus, setDropStatus] = useState<Item['status'] | null>(null)
  const [dropRow, setDropRow] = useState<string | null>(null)
  const dragged = items.find((i) => i.id === draggingId)
  const dragging = draggingId !== null
  const endDrag = () => {
    setDraggingId(null)
    setDropStatus(null)
    setDropRow(null)
  }

  // The list grows up to its sixth Item, then it scrolls.
  const listRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    const fit = () => {
      const rows = list.querySelectorAll('button[draggable]')
      list.style.maxHeight =
        rows.length > 6
          ? `${rows[5].getBoundingClientRect().bottom - list.getBoundingClientRect().top + list.scrollTop}px`
          : ''
    }
    fit()
    // Titles wrap differently when the width changes.
    const resized = new ResizeObserver(() => requestAnimationFrame(fit))
    resized.observe(list)
    return () => resized.disconnect()
  })

  const cited = manualPagesCiting(tema.id)
  return (
    <div className="pane tema-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Topic')}
            help="topic"
            kindIcon={<IconTema className={temaStatusIconClass(items)} />}
            backLabel={backLabel}
            onBack={onBack}
            crumbs={[
              ...(account && onOpenAccount
                ? [{ label: account.name, onClick: onOpenAccount }]
                : []),
              {
                label: project.name,
                onClick: onOpenProject,
              },
            ]}
          />
          <TitleInput
            value={tema.title}
            aria-label={tr('Topic title')}
            onChange={(title) => onChange({ title })}
          />
        </div>
        <div className="pane-actions">
          <DashboardToggle
            hidden={Boolean(tema.dashboard_hidden)}
            onHide={(dashboard_hidden) => onChange({ dashboard_hidden })}
          />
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
          <div
            className="tema-tracked-tile"
            title={tr('Tracked time')}
            aria-label={tr('Tracked time {0}', formatTrackedDuration(trackedMs))}
          >
            <IconTimeline className="kind-icon tema-tracked-clock" />
            <span className="tracked-total">
              {formatTrackedDuration(trackedMs)}
            </span>
          </div>
        ) : null}
        {entity.tema_due_dates ? (
          <div className="tema-dates">
            <CalendarDateFields
              show="dates"
              startDate={tema.start_date}
              endDate={tema.end_date}
              dueAt={tema.due_at}
              onDueChange={(due_at) => onChange({ due_at })}
            />
          </div>
        ) : null}
        <div className="tema-manual">
          {cited.length > 0 ? (
            <>
              <span>{tr('Described in Knowledge:')}</span>
              {cited.map((p) => (
                <button key={p.id} type="button" className="manual-open" onClick={() => onOpenManual(p.id)}>
                  <IconManual className="kind-icon" />{p.title}
                </button>
              ))}
            </>
          ) : (
            <button type="button" className="manual-open add-knowledge" onClick={onAddToManual}>
              <IconManual className="kind-icon" />{tr('Add to Knowledge')}</button>
          )}
        </div>
      </div>

      <div className="props-split">
        <section className="props" aria-label={tr('Properties')}>
          <div className="props-head">
            <span>{tr('Properties')}</span>
          </div>
          {temaCfg.dimensions.type ? (
            <div
              className="prop-row tema-type-row"
              role="radiogroup"
              aria-label={tr('Type')}
            >
              <div className="prop-key">{tr('type')}</div>
              <div className="prop-val">
                <CustomOptionRadios
                  name={`tema-type-${tema.id}`}
                  value={tema.tema_type === 'mixed' ? null : tema.tema_type}
                  options={typeOpts}
                  allowCustom={entity.tema_custom_type}
                  onChange={(tema_type) => onChange({ tema_type })}
                  iconFor={(id) => <TemaTypeIcon type={id} />}
                />
              </div>
            </div>
          ) : null}
          <div className="prop-row tema-stage-row" role="group" aria-label={tr('Stage')}>
            <div className="prop-key">{tr('stage')}</div>
            <div className="prop-val">
              <CustomOptionRadios
                name={`tema-stage-${tema.id}`}
                value={tema.stage}
                options={stageOpts}
                allowCustom={entity.tema_custom_stage}
                onChange={(stage) => onChange({ stage })}
              />
            </div>
          </div>
          <TeamRows
            kind="tema"
            owner={tema}
            onChanged={onLinksChanged}
          />
          {showTemaPriority ? (
            <div
              className="prop-row tema-priority-row"
              role="group"
              aria-label={tr('Priority')}
            >
              <div className="prop-key">{tr('priority')}</div>
              <div className="prop-val">
                {temaCfg.priorities.map((p) => (
                  <label key={p.value} className="check item-priority-option">
                    <input
                      type="radio"
                      name={`tema-priority-${tema.id}`}
                      checked={tema.priority === p.value}
                      onChange={() => onChange({ priority: p.value })}
                    />
                    <PriorityMark
                      className="priority-mark inline"
                      size={14}
                      level={p.value}
                    />
                    {optionLabel(p, String(p.value))}
                  </label>
                ))}
              </div>
            </div>
          ) : null}
          {entity.tema_due_dates ? (
            <CalendarDateFields
              show="due"
              startDate={tema.start_date}
              endDate={tema.end_date}
              dueAt={tema.due_at}
              onDueChange={(due_at) => onChange({ due_at })}
            />
          ) : null}
        </section>
        {showTimeTrackingUi ? (
          <TimeTracker
            subject={{ kind: 'tema', id: tema.id }}
            logPopup
            onTimeChanged={onTimeChanged}
          />
        ) : null}
      </div>
      <div className="tema-items">
        <div className="item-list-sort-bar">
          <ItemListSortControls value={itemSort} onChange={onItemSortChange} />
        </div>
        <div className="tema-item-groups" ref={listRef}>
          {groups.map((group) => {
            const groupItems = sortListedItems(
              items.filter((item) => item.status === group.status),
              itemSort.field,
              itemSort.dir,
              () => tema.stage,
            )
            if (groupItems.length === 0 && group.status !== 'todo' && !dragging) {
              return null
            }
            return (
              <section
                key={group.status}
                className={`tema-item-group status-${group.status} ${dropStatus === group.status ? 'drop-target' : ''}`.trim()}
                onDragOver={(e) => {
                  if (acceptInProject(e, project.id))
                    setDropStatus(dragged?.status === group.status ? null : group.status)
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null))
                    setDropStatus(null)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  endDrag()
                  const itemId = draggedItemId(e)
                  // An Item of another Topic (from the sidebar) keeps its status.
                  if (items.some((i) => i.id === itemId))
                    onItemStatusChange(itemId, group.status)
                }}
              >
                <h2 className="tema-item-group-heading">
                  {group.label}
                  <span className="muted small">{groupItems.length}</span>
                </h2>
                <ul className="moc-items flat">
                  {groupItems.map((item, index) => (
                    <li
                      key={item.id}
                      className={
                        dropRow === item.id && dragged
                          ? groupItems.indexOf(dragged) < index
                            ? 'drop-after'
                            : 'drop-before'
                          : undefined
                      }
                      onDragOver={(e) => {
                        // Rows take the drop only to reorder their own group.
                        if (dragged?.status !== group.status) return
                        if (acceptInProject(e, project.id))
                          setDropRow(dragged.id === item.id ? null : item.id)
                      }}
                      onDrop={(e) => {
                        const itemId = draggedItemId(e)
                        const ids = groupItems.map((i) => i.id)
                        if (!ids.includes(itemId)) return
                        e.preventDefault()
                        e.stopPropagation()
                        endDrag()
                        if (itemId !== item.id)
                          onItemReorder(moveInOrder(ids, itemId, item.id))
                      }}
                    >
                      <button
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          dragItemInProject(e, item.id, project.id)
                          // Changing the page inside dragstart cancels the drag.
                          window.setTimeout(() => setDraggingId(item.id))
                        }}
                        onDragEnd={endDrag}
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
              </section>
            )
          })}
        </div>
        {/* Outside the scrolling list, so it is always at hand. */}
        <ul className="moc-items flat tema-item-add">
          <li>
            <button
              type="button"
              className="add-inline add-action"
              onClick={onCreateItem}
            >
              <IconPlus className="kind-icon" />{tr('Item')}</button>
          </li>
        </ul>
      </div>
      <div className="body-field tema-notes-field">
        <button
          type="button"
          className="tema-notes-toggle"
          aria-expanded={notesOpen}
          aria-controls={`tema-notes-${tema.id}`}
          onClick={() => {
            const next = !notesOpen
            setNotesOpen(next)
            saveTemaNotesOpenPref(next)
          }}
        >
          {notesOpen ? (
            <IconTreeExpanded className="chevron kind-icon open" />
          ) : (
            <IconTreeCollapsed className="chevron kind-icon" />
          )}
          <span>{tr('Notes')}</span>
        </button>
        {notesOpen ? (
          <div id={`tema-notes-${tema.id}`}>
            <NotesEditor
              key={tema.id}
              value={tema.notes}
              rows={8}
              aria-label={tr('Topic notes')}
              onChange={(notes) => onChange({ notes })}
            />
          </div>
        ) : null}
      </div>
      <div className="tema-foot">
        <EntityFeatures ownerKind="tema" ownerId={tema.id} onChanged={onLinksChanged} />
        <p className="page-timestamps">
          <span>{tr('created ')}{formatDateTime(tema.created_at)}</span>
          <span>{tr('updated ')}{formatDateTime(tema.updated_at)}</span>
        </p>
      </div>
      <EntityLinksSection
        {...linkSections('tema', tema.id)}
        ownerKind="tema"
        ownerId={tema.id}
        tick={linksTick}
        onChanged={onLinksChanged}
        onFlash={onFlash}
      />

      <EntityDocuments
        ownerKind="tema"
        ownerId={tema.id}
        tick={linksTick}
        onChanged={onLinksChanged}
        onFlash={onFlash}
      />

    </div>
  )
}
