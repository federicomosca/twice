import { useState } from 'react'
import { formatDateTime } from '../lib/formatDate'
import type { Account, Item, ItemStatus, Project, Tema } from '../db/types'
import { isActivePriorityStatus, itemVisualStatus } from '../lib/itemStatus'
import { parseCrmArtifact } from '../lib/crmArtifact'
import { ArtifactTagInput } from './ArtifactTagInput'
import { CustomOptionRadios } from './CustomOptionRadios'
import {
  ITEM_PRIORITIES,
  nextPriority,
  priorityLabel,
} from '../lib/itemPriority'
import {
  getProjectConfig,
  getWorkspaceEntityConfig,
  listArtifactTags,
  rememberArtifactTag,
} from '../db/queries'
import { optionLabel } from '../lib/projectConfig'
import { projectConfigFromEntity } from '../lib/workspaceEntityConfig'
import { EntityLinksSection } from './EntityLinksSection'
import { ItemRelationsSection } from './ItemRelationsSection'
import { IconBook, IconItem, IconTrash } from './KindIcons'
import { ItemTypeIcon } from './ItemTypeTag'
import { NotesEditor } from './NotesEditor'
import { PaneBackNav } from './PaneBackNav'
import { PromptDialog } from './PromptDialog'
import { PriorityMark } from './PriorityMark'
import { TeamRows } from './TeamRows'
import { TimeTracker } from './TimeTracker'
import { TitleInput } from './TitleInput'
import { CalendarDateFields } from './CalendarDateFields'

type Props = {
  item: Item
  project: Project | null
  account?: Account | null
  temi: Tema[]
  sourceItem?: Item | null
  onChange: (patch: Partial<Item>) => void
  /** History Back (previous view); falls back to tree parent if omitted. */
  onBack?: () => void
  backLabel?: string
  /** Breadcrumb: open project (tree ascent). */
  onBackToProject: () => void
  /** Breadcrumb: open tema (tree ascent). */
  onBackToTema?: (temaId: string) => void
  onOpenAccount?: (accountId: string) => void
  onDelete?: () => void
  onMarkAsLesson?: () => void
  onOpenSourceItem?: (id: string) => void
  /** Open another item (relations list). */
  onOpenItem?: (id: string) => void
  /** Create a new item in this project, already related to this one. */
  onCreateRelatedItem?: () => void
  /** Called after timer start/stop/edit/delete so rollups refresh. */
  onTimeChanged?: () => void
  /** When false, hide the Time tracker section. */
  showTimeTrackingUi?: boolean
  linksTick?: number
  onLinksChanged?: () => void
  onFlash?: (message: string) => void
}

const FALLBACK_STATUSES: { value: ItemStatus; label: string }[] = [
  { value: 'todo', label: 'To do' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'done', label: 'Done' },
]

export function ItemEditor({
  item,
  project,
  account = null,
  temi,
  sourceItem = null,
  onChange,
  onBack: onNavigateBack,
  backLabel: navigateBackLabel,
  onBackToProject,
  onBackToTema,
  onOpenAccount,
  onDelete,
  onMarkAsLesson,
  onOpenSourceItem,
  onOpenItem,
  onCreateRelatedItem,
  onTimeChanged,
  showTimeTrackingUi = true,
  linksTick,
  onLinksChanged,
  onFlash,
}: Props) {
  const config = project
    ? getProjectConfig(project)
    : projectConfigFromEntity(getWorkspaceEntityConfig())
  const showPriorityDim = config.dimensions.priority
  const showPriority = isActivePriorityStatus(item.status) && showPriorityDim
  const showStatus = config.dimensions.status
  const showType = config.dimensions.type
  const [releasePromptOpen, setReleasePromptOpen] = useState(false)
  const [releaseDraft, setReleaseDraft] = useState<string | null>(null)
  const statusOptions =
    config.statuses.length > 0
      ? config.statuses.map((s) => ({
          value: s.id as ItemStatus,
          label: optionLabel(s, s.id),
        }))
      : FALLBACK_STATUSES
  const customTypeAllowed = getWorkspaceEntityConfig().item_custom_type
  const customStageAllowed = getWorkspaceEntityConfig().item_custom_stage
  const typeOptions = config.item_types.filter((t) => t.id !== 'mixed')
  const stageOptions = config.stages
  const parentTema = item.tema_id
    ? temi.find((t) => t.id === item.tema_id) ?? null
    : null
  const treeBackLabel = parentTema?.title ?? project?.name ?? 'Project'
  const backLabel = navigateBackLabel ?? treeBackLabel
  const onBack = () => {
    if (onNavigateBack) {
      onNavigateBack()
      return
    }
    if (parentTema && onBackToTema) onBackToTema(parentTema.id)
    else onBackToProject()
  }

  return (
    <div className="pane item-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind="Item"
            kindIcon={
              <IconItem
                className={`kind-icon item-icon ${itemVisualStatus(item)}`}
                status={itemVisualStatus(item)}
                priority={item.priority}
              />
            }
            backLabel={backLabel}
            onBack={onBack}
            crumbs={[
              ...(account
                ? [
                    {
                      label: account.name,
                      onClick: onOpenAccount
                        ? () => onOpenAccount(account.id)
                        : undefined,
                    },
                  ]
                : []),
              ...(project
                ? [
                    {
                      label: project.name,
                      onClick: onBackToProject,
                    },
                  ]
                : []),
              ...(parentTema
                ? [
                    {
                      label: parentTema.title,
                      onClick: onBackToTema
                        ? () => onBackToTema(parentTema.id)
                        : undefined,
                    },
                  ]
                : []),
            ]}
          />

          <div className="title-row">
            {showPriority ? (
              <button
                type="button"
                className={`priority-btn level-${item.priority} on`}
                title={`Priority ${priorityLabel(item.priority)} (click to cycle)`}
                aria-label={`Priority ${priorityLabel(item.priority)}`}
                onClick={() =>
                  onChange({ priority: nextPriority(item.priority) })
                }
              >
                <PriorityMark size={16} level={item.priority} />
              </button>
            ) : null}
            <TitleInput
              value={item.title}
              onChange={(title) => onChange({ title })}
              aria-label="Item title"
            />
          </div>
        </div>
        {onMarkAsLesson || onDelete ? (
          <div className="pane-actions">
            {onMarkAsLesson ? (
              <button
                type="button"
                className="ghost icon-action"
                title="Learnt something — copy this item to Learn as a lesson"
                aria-label="Learnt something"
                onClick={onMarkAsLesson}
              >
                <IconBook className="kind-icon" />
              </button>
            ) : null}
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
        ) : null}
      </header>

      {item.source_item_id ? (
        <p className="lesson-source">
          {sourceItem && onOpenSourceItem ? (
            <button
              type="button"
              className="linkish"
              onClick={() => onOpenSourceItem(item.source_item_id!)}
            >
              Source item: {sourceItem.title}
            </button>
          ) : (
            <span className="muted small">Source item linked</span>
          )}
        </p>
      ) : null}

      <section className="props" aria-label="Properties">
        <div className="props-head">
          <span>Properties</span>
        </div>

        {showStatus ? (
          <div className="prop-row" role="radiogroup" aria-label="Status">
            <div className="prop-key">status</div>
            <div className="prop-val">
              {statusOptions.map((s) => (
                <label key={s.value} className="check">
                  <input
                    type="radio"
                    name={`item-status-${item.id}`}
                    checked={item.status === s.value}
                    onChange={() => onChange({ status: s.value })}
                  />
                  {s.label}
                </label>
              ))}
            </div>
          </div>
        ) : null}

        {showType ? (
          <div className="prop-row" role="radiogroup" aria-label="Type">
            <div className="prop-key">type</div>
            <div className="prop-val">
              <CustomOptionRadios
                name={`item-type-${item.id}`}
                value={item.item_type}
                options={typeOptions}
                allowCustom={customTypeAllowed}
                onChange={(item_type) => onChange({ item_type })}
                iconFor={(id) => <ItemTypeIcon type={id} />}
              />
            </div>
          </div>
        ) : null}

        <div
          className="prop-row item-stage-row"
          role="radiogroup"
          aria-label="Stage"
        >
          <div className="prop-key">stage</div>
          <div className="prop-val">
            <CustomOptionRadios
              name={`item-stage-${item.id}`}
              value={item.stage}
              options={stageOptions}
              allowCustom={customStageAllowed}
              onChange={(stage) => onChange({ stage })}
            />
          </div>
        </div>

        <div className="prop-row item-to-release-row">
          <label className="prop-key" htmlFor={`item-to-release-${item.id}`}>
            to release
          </label>
          <div className="prop-val">
            <label className="item-to-release-check">
              <input
                id={`item-to-release-${item.id}`}
                type="checkbox"
                checked={item.to_release}
                onChange={(e) => {
                  if (!e.target.checked) {
                    onChange({ to_release: false })
                  } else if (item.crm_artifact?.trim()) {
                    onChange({ to_release: true })
                  } else {
                    // Needs a component name (artifact) before it can be released.
                    setReleaseDraft(null)
                    setReleasePromptOpen(true)
                  }
                }}
              />
              <span className="muted small">
                A component to promote Dev → UAT → Production. Once Done it
                appears in Pipeline.
              </span>
            </label>
          </div>
        </div>

        <div className="prop-row item-crm-artifact-row">
            <label className="prop-key" htmlFor={`item-crm-artifact-${item.id}`}>
              artifact
            </label>
            <div className="prop-val">
              <ArtifactTagInput
                // Remount when the value is set from outside (release prompt),
                // otherwise the field keeps showing its empty edit state.
                key={`${item.id}:${item.crm_artifact ?? ''}`}
                id={`item-crm-artifact-${item.id}`}
                value={item.crm_artifact}
                tags={listArtifactTags()}
                onChange={(next) =>
                  onChange({ crm_artifact: parseCrmArtifact(next ?? '') })
                }
                onRemember={rememberArtifactTag}
              />
            </div>
          </div>

        <div className="prop-row">
          <div className="prop-key">tema</div>
          <div className="prop-val">
            <select
              value={item.tema_id ?? ''}
              onChange={(e) =>
                onChange({ tema_id: e.target.value ? e.target.value : null })
              }
            >
              <option value="">— Quick Item —</option>
              {temi.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {showPriority ? (
          <div
            className="prop-row"
            role="radiogroup"
            aria-label="Priority"
          >
            <div className="prop-key">priority</div>
            <div className="prop-val">
              {(config.priorities.length > 0
                ? config.priorities
                : ITEM_PRIORITIES.map((p) => ({
                    value: p.value,
                    label_en: p.label,
                    label_it: p.label,
                  }))
              ).map((p) => (
                <label key={p.value} className="check item-priority-option">
                  <input
                    type="radio"
                    name={`item-priority-${item.id}`}
                    checked={item.priority === p.value}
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

        <CalendarDateFields
          startDate={item.start_date}
          endDate={item.end_date}
          dueAt={item.due_at}
          dueMax={parentTema?.due_at}
          onDueChange={(due_at) => onChange({ due_at })}
        />

        <TeamRows
          kind="item"
          owner={item}
          onShare={(shared) => onChange({ shared })}
          onChanged={onLinksChanged}
        />
      </section>

      {showTimeTrackingUi ? (
        <TimeTracker
          subject={{ kind: 'item', id: item.id }}
          onTimeChanged={onTimeChanged}
        />
      ) : null}

      <EntityLinksSection
        ownerKind="item"
        ownerId={item.id}
        tick={linksTick}
        onChanged={onLinksChanged}
        onFlash={onFlash}
      />

      {onOpenItem && onCreateRelatedItem ? (
        <ItemRelationsSection
          item={item}
          tick={linksTick}
          onChanged={onLinksChanged}
          onFlash={onFlash}
          onOpenItem={onOpenItem}
          onCreateRelated={onCreateRelatedItem}
        />
      ) : null}

      <label className="body-field">
        <span>Notes</span>
        <NotesEditor
          value={item.body}
          rows={14}
          placeholder="Free text… Use - for lists, Tab to indent"
          aria-label="Item notes"
          onChange={(body) => onChange({ body })}
        />
      </label>

      <footer className="editor-meta">
        <span>created {formatDateTime(item.created_at)}</span>
        <span>updated {formatDateTime(item.updated_at)}</span>
      </footer>

      {releasePromptOpen ? (
        <PromptDialog
          title="Component to release"
          message="Which component are you releasing (e.g. “script”)? It becomes the item's artifact and is the name shown in Pipeline."
          confirmLabel="Flag to release"
          canConfirm={Boolean(releaseDraft?.trim())}
          onCancel={() => setReleasePromptOpen(false)}
          onConfirm={() => {
            const artifact = parseCrmArtifact(releaseDraft ?? '')
            if (!artifact) return
            onChange({ crm_artifact: artifact, to_release: true })
            setReleasePromptOpen(false)
          }}
        >
          <ArtifactTagInput
            id={`item-release-artifact-${item.id}`}
            value={releaseDraft}
            tags={listArtifactTags()}
            onChange={setReleaseDraft}
            onRemember={rememberArtifactTag}
          />
        </PromptDialog>
      ) : null}
    </div>
  )
}
