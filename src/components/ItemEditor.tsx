import { useState } from 'react'
import { formatDateTime } from '../lib/formatDate'
import type { Account, Item, ItemStatus, Project, Tema } from '../db/types'
import { isActivePriorityStatus, itemVisualStatus } from '../lib/itemStatus'
import { parseCrmArtifact } from '../lib/crmArtifact'
import { ArtifactTagInput } from './ArtifactTagInput'
import { CustomOptionRadios } from './CustomOptionRadios'
import {
  ITEM_PRIORITIES,
} from '../lib/itemPriority'
import {
  getProjectConfig,
  getWorkspaceEntityConfig,
  listArtifactTags,
  rememberArtifactTag,
} from '../db/queries'
import { optionLabel } from '../lib/projectConfig'
import { projectConfigFromEntity } from '../lib/workspaceEntityConfig'
import { linkSections } from '../db/linkSections'
import { EntityDocuments } from './EntityDocuments'
import { EntityFeatures } from './EntityFeatures'
import { EntityLinksSection } from './EntityLinksSection'
import { ItemRelationsSection } from './ItemRelationsSection'
import { IconBook, IconItem, IconPipeline, IconTrash } from './KindIcons'
import { ItemTypeIcon } from './ItemTypeTag'
import { NotesEditor } from './NotesEditor'
import { PaneBackNav } from './PaneBackNav'
import { PromptDialog } from './PromptDialog'
import { PriorityMark } from './PriorityMark'
import { TeamRows } from './TeamRows'
import { ToggleButton } from './ToggleButton'
import { TimeTracker } from './TimeTracker'
import { TitleInput } from './TitleInput'
import { CalendarDateFields } from './CalendarDateFields'
import { tr } from '../lib/i18n/tr'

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
      : FALLBACK_STATUSES.map((s) => ({ ...s, label: tr(s.label) }))
  const customTypeAllowed = getWorkspaceEntityConfig().item_custom_type
  const customStageAllowed = getWorkspaceEntityConfig().item_custom_stage
  const typeOptions = config.item_types.filter((t) => t.id !== 'mixed')
  const stageOptions = config.stages
  const parentTema = item.tema_id
    ? temi.find((t) => t.id === item.tema_id) ?? null
    : null
  const treeBackLabel = parentTema?.title ?? project?.name ?? tr('Project')
  const backLabel = navigateBackLabel ?? treeBackLabel
  const onBack = () => {
    if (onNavigateBack) {
      onNavigateBack()
      return
    }
    if (parentTema && onBackToTema) onBackToTema(parentTema.id)
    else onBackToProject()
  }

  const flagToRelease = (tag: string | null) => {
    const artifact = parseCrmArtifact(tag ?? '')
    if (!artifact) return
    onChange({ crm_artifact: artifact, to_release: true })
    setReleasePromptOpen(false)
  }

  return (
    <div className="pane item-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Item')}
            help="item"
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
            <TitleInput
              value={item.title}
              onChange={(title) => onChange({ title })}
              aria-label={tr('Item title')}
            />
          </div>
        </div>
        {onMarkAsLesson || onDelete ? (
          <div className="pane-actions">
            {onMarkAsLesson ? (
              <button
                type="button"
                className="ghost icon-action"
                title={tr('Learnt something — copy this Item to Books as a page')}
                aria-label={tr('Learnt something')}
                onClick={onMarkAsLesson}
              >
                <IconBook className="kind-icon" />
              </button>
            ) : null}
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
        ) : null}
      </header>

      {item.source_item_id ? (
        <p className="lesson-source">
          {sourceItem && onOpenSourceItem ? (
            <button
              type="button"
              className="linkish"
              onClick={() => onOpenSourceItem(item.source_item_id!)}
            >{tr('Source item: ')}{sourceItem.title}
            </button>
          ) : (
            <span className="muted small">{tr('Source Item linked')}</span>
          )}
        </p>
      ) : null}

      <EntityFeatures
        ownerKind="item"
        ownerId={item.id}
        onChanged={onLinksChanged}
      />

      <div className="props-split">
        <section className="props" aria-label={tr('Properties')}>
          <div className="props-head">
            <span>{tr('Properties')}</span>
          </div>

          <div className="prop-row">
            <div className="prop-key">{tr('topic')}</div>
            <div className="prop-val">
              <select
                value={item.tema_id ?? ''}
                onChange={(e) =>
                  onChange({ tema_id: e.target.value ? e.target.value : null })
                }
              >
                <option value="">{tr('— Quick Item —')}</option>
                {temi.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="prop-row item-status-row" role="group" aria-label={tr('Status')}>
            <div className="prop-key">{tr('status')}</div>
            <div className="prop-val">
              {showStatus
                ? statusOptions.map((s) => (
                    <ToggleButton
                      key={s.value}
                      pressed={item.status === s.value}
                      // One status is always on: pressing it again changes nothing.
                      onChange={(on) => {
                        if (on) onChange({ status: s.value })
                      }}
                    >
                      {s.label}
                    </ToggleButton>
                  ))
                : null}
            </div>
          </div>

          {showType ? (
            <div className="prop-row" role="radiogroup" aria-label={tr('Type')}>
              <div className="prop-key">{tr('type')}</div>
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
            aria-label={tr('Stage')}
          >
            <div className="prop-key">{tr('stage')}</div>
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

          <TeamRows
            kind="item"
            owner={item}
            onHide={(dashboard_hidden) => onChange({ dashboard_hidden })}
            onChanged={onLinksChanged}
          />

          {showPriority ? (
            <div
              className="prop-row"
              role="radiogroup"
              aria-label={tr('Priority')}
            >
              <div className="prop-key">{tr('priority')}</div>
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
        </section>
        <div className="props-side">
          <section className="props props-mini" aria-label={tr('Artifact')}>
            <div className="prop-row item-crm-artifact-row">
                <label className="prop-key" htmlFor={`item-crm-artifact-${item.id}`}>{tr('artifact')}</label>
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
            <div className="prop-row item-release-row">
              {/* A flag of its own: it stays on whatever the status. */}
              <span className="item-release">
                <ToggleButton
                  id={`item-to-release-${item.id}`}
                  pressed={item.to_release}
                  onChange={(on) => {
                    if (!on) {
                      onChange({ to_release: false })
                    } else if (item.crm_artifact?.trim()) {
                      onChange({ to_release: true })
                    } else {
                      // Needs a component name (artifact) before it can be released.
                      setReleaseDraft(null)
                      setReleasePromptOpen(true)
                    }
                  }}
                ><IconPipeline className="kind-icon" />{tr('Release artifact')}</ToggleButton>
              </span>
            </div>
          </section>
          {showTimeTrackingUi ? (
            <TimeTracker
              subject={{ kind: 'item', id: item.id }}
              logPopup
              onTimeChanged={onTimeChanged}
            />
          ) : null}
        </div>


      </div>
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
        <span>{tr('Notes')}</span>
        <NotesEditor
          key={item.id}
          value={item.body}
          rows={14}
          aria-label={tr('Item notes')}
          onChange={(body) => onChange({ body })}
        />
      </label>

      <EntityLinksSection
        {...linkSections('item', item.id)}
        ownerKind="item"
        ownerId={item.id}
        tick={linksTick}
        onChanged={onLinksChanged}
        onFlash={onFlash}
      />

      <EntityDocuments
        ownerKind="item"
        ownerId={item.id}
        tick={linksTick}
        onChanged={onLinksChanged}
        onFlash={onFlash}
      />

      <p className="page-timestamps">
        <span>{tr('created ')}{formatDateTime(item.created_at)}</span>
        <span>{tr('updated ')}{formatDateTime(item.updated_at)}</span>
      </p>

      {releasePromptOpen ? (
        <PromptDialog
          title={tr('Component to release')}
          message={tr('Which component are you releasing (e.g. “script”)? It becomes the Item\'s artifact and is the name shown in Pipeline.')}
          confirmLabel={tr('Flag to release')}
          canConfirm={Boolean(releaseDraft?.trim())}
          onCancel={() => setReleasePromptOpen(false)}
          onConfirm={() => flagToRelease(releaseDraft)}
        >
          <ArtifactTagInput
            id={`item-release-artifact-${item.id}`}
            value={releaseDraft}
            tags={listArtifactTags()}
            onChange={setReleaseDraft}
            onRemember={rememberArtifactTag}
            onEnter={flagToRelease}
          />
        </PromptDialog>
      ) : null}
    </div>
  )
}
