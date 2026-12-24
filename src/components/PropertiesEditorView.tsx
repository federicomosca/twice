import { tr } from '../lib/i18n/tr'
import { useMemo, useState } from 'react'
import type { WorkspaceSettings } from '../db/types'
import {
  optionLabel,
  type LabeledOption,
  type PriorityOption,
} from '../lib/projectConfig'
import {
  applyArtifactTagCatalog,
  listArtifactTags,
  type ArtifactTagEdit,
} from '../db/queries'
import { parseWorkspaceEntityConfig } from '../lib/workspaceEntityConfig'
import { useI18n } from '../hooks/useI18n'
import { IconPlus, IconPropertiesEditor, IconTrash } from './KindIcons'
import { PaneBackNav } from './PaneBackNav'
import {
  SettingsPageActions,
  SettingsSectionCard,
  useSectionDraft,
} from './settingsSection'
import { PageHelp } from './PageHelp'

type EntityRow = {
  logicalName: string
  label: string
}

/**
 * Vault settings table: logical name (read-only) + label (editable).
 * Column ids are fixed — no add/remove.
 */
function EntityOptionTable({
  title,
  rows,
  onChange,
  disabled,
}: {
  title: string
  rows: EntityRow[]
  onChange: (next: EntityRow[]) => void
  disabled?: boolean
}) {
  const { t } = useI18n()
  return (
    <div className="project-config-list entity-config-table-wrap">
      <div className="project-config-list-head">
        <strong>{title}</strong>
      </div>
      <table className="entity-config-table">
        <thead>
          <tr>
            <th>{t('workspaces.entity.logicalName')}</th>
            <th>{t('workspaces.entity.label')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${row.logicalName}-${index}`}>
              <td>
                <code className="project-config-id">{row.logicalName}</code>
              </td>
              <td>
                <input
                  value={row.label}
                  disabled={disabled}
                  aria-label={`${title} ${t('workspaces.entity.label')}`}
                  onChange={(e) => {
                    const label = e.target.value
                    onChange(
                      rows.map((r, i) =>
                        i === index ? { ...r, label } : r,
                      ),
                    )
                  }}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function labeledToRows(options: LabeledOption[]): EntityRow[] {
  return options.map((o) => ({
    logicalName: o.id,
    label: optionLabel(o, o.id),
  }))
}

function rowsToLabeled(
  rows: EntityRow[],
  previous: LabeledOption[],
): LabeledOption[] {
  return rows.map((row) => {
    const prev = previous.find((o) => o.id === row.logicalName)
    // An untouched row keeps both languages: what is shown may be a translation.
    const same = prev && row.label === optionLabel(prev, prev.id)
    return {
      id: row.logicalName,
      label_en: same ? prev.label_en : row.label,
      label_it: same ? prev.label_it : row.label,
      group: prev?.group,
    }
  })
}

function ArtifactTagTable({
  title,
  rows,
  onChange,
  disabled,
}: {
  title: string
  rows: ArtifactTagEdit[]
  onChange: (next: ArtifactTagEdit[]) => void
  disabled?: boolean
}) {
  const { t } = useI18n()
  return (
    <div className="project-config-list entity-config-table-wrap">
      <div className="project-config-list-head">
        <strong>{title}</strong>
        <button
          type="button"
          className="ghost add-action"
          disabled={disabled}
          onClick={() => onChange([...rows, { origin: null, label: '' }])}
        >
          <IconPlus className="kind-icon" />
          {t('workspaces.entity.addTag')}
        </button>
      </div>
      {rows.length === 0 ? (
        <p className="muted small">{t('workspaces.entity.noTags')}</p>
      ) : (
        <ul className="artifact-tag-grid">
          {rows.map((row, index) => (
            <li
              key={`${row.origin ?? 'new'}-${index}`}
              className="artifact-tag-cell"
            >
              <input
                value={row.label}
                disabled={disabled}
                aria-label={`${title} ${index + 1}`}
                placeholder={t('workspaces.entity.tagPlaceholder')}
                onChange={(e) => {
                  const label = e.target.value
                  onChange(
                    rows.map((r, i) =>
                      i === index ? { ...r, label } : r,
                    ),
                  )
                }}
              />
              <button
                type="button"
                className="ghost danger icon-action"
                disabled={disabled}
                title={t('common.delete')}
                aria-label={t('common.delete')}
                onClick={() =>
                  onChange(rows.filter((_, i) => i !== index))
                }
              >
                <IconTrash className="kind-icon" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function prioritiesToRows(options: PriorityOption[]): EntityRow[] {
  return options.map((o) => ({
    logicalName: String(o.value),
    label: optionLabel(o, String(o.value)),
  }))
}

function rowsToPriorities(
  rows: EntityRow[],
  previous: PriorityOption[],
): PriorityOption[] {
  const out: PriorityOption[] = []
  for (const row of rows) {
    const value = Number(row.logicalName)
    if (value !== 1 && value !== 2 && value !== 3) continue
    const prev = previous.find((p) => p.value === value)
    if (prev && row.label === optionLabel(prev, String(value))) {
      out.push(prev)
      continue
    }
    out.push({
      value,
      label_en: row.label || prev?.label_en || String(value),
      label_it: row.label || prev?.label_it || row.label || String(value),
    })
  }
  return out
}

type PropsDraft = {
  stages: LabeledOption[]
  item_types: LabeledOption[]
  statuses: LabeledOption[]
  priorities: PriorityOption[]
  artifact_tags: ArtifactTagEdit[]
}

type EntityConfigPatch = {
  stages: LabeledOption[]
  item_types: LabeledOption[]
  statuses: LabeledOption[]
  priorities: PriorityOption[]
}

type Props = {
  settings: WorkspaceSettings
  busy?: boolean
  onChangeEntityConfig: (patch: EntityConfigPatch) => void
  onBack: () => void
  backLabel?: string
}

/**
 * Dedicated page for vault entity labels (stages, types, statuses,
 * priorities). Opened from Vault settings.
 */
export function PropertiesEditorView({
  settings,
  busy = false,
  onChangeEntityConfig,
  onBack,
  backLabel = tr('Vault settings'),
}: Props) {
  const { t } = useI18n()
  const entity = useMemo(
    () => parseWorkspaceEntityConfig(settings.entity_config_json),
    [settings.entity_config_json],
  )

  const saved: PropsDraft = {
    stages: entity.stages,
    item_types: entity.item_types,
    statuses: entity.statuses,
    priorities: entity.priorities,
    artifact_tags: listArtifactTags().map((t) => ({ origin: t, label: t })),
  }
  const [tab, setTab] = useState<'stages' | 'types' | 'statuses' | 'priority' | 'tags'>('stages')
  const props = useSectionDraft(saved)

  return (
    <div className="pane workspaces-pane workspace-settings-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={t('workspaces.entity.propertiesEditor')}
            kindIcon={<IconPropertiesEditor className="kind-icon" />}
            backLabel={backLabel}
            onBack={onBack}
          />
          <div className="page-title">
            <h1>{t('workspaces.entity.propertiesEditor')}</h1>
            <PageHelp page="properties" />
          </div>
        </div>
      </header>

      <SettingsSectionCard
        title={t('workspaces.entity.propertiesEditor')}
        hideHeading
        showActions={false}
      >
        <div className="properties-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'stages'}
            className={tab === 'stages' ? 'on' : ''}
            onClick={() => setTab('stages')}
          >
            {t('workspaces.entity.stages')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'types'}
            className={tab === 'types' ? 'on' : ''}
            onClick={() => setTab('types')}
          >
            {t('workspaces.entity.types')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'statuses'}
            className={tab === 'statuses' ? 'on' : ''}
            onClick={() => setTab('statuses')}
          >
            {t('workspaces.entity.statuses')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'priority'}
            className={tab === 'priority' ? 'on' : ''}
            onClick={() => setTab('priority')}
          >
            {t('workspaces.entity.priority')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'tags'}
            className={tab === 'tags' ? 'on' : ''}
            onClick={() => setTab('tags')}
          >
            {t('workspaces.entity.artifactTags')}
          </button>
        </div>
        {tab === 'stages' ? (
          <EntityOptionTable
            title={t('workspaces.entity.stages')}
            rows={labeledToRows(props.draft.stages)}
            disabled={busy}
            onChange={(rows) =>
              props.setDraft({
                ...props.draft,
                stages: rowsToLabeled(rows, props.draft.stages),
              })
            }
          />
        ) : null}
        {tab === 'types' ? (
          <EntityOptionTable
            title={t('workspaces.entity.types')}
            rows={labeledToRows(props.draft.item_types)}
            disabled={busy}
            onChange={(rows) =>
              props.setDraft({
                ...props.draft,
                item_types: rowsToLabeled(rows, props.draft.item_types),
              })
            }
          />
        ) : null}
        {tab === 'statuses' ? (
          <EntityOptionTable
            title={t('workspaces.entity.statuses')}
            rows={labeledToRows(props.draft.statuses)}
            disabled={busy}
            onChange={(rows) =>
              props.setDraft({
                ...props.draft,
                statuses: rowsToLabeled(rows, props.draft.statuses),
              })
            }
          />
        ) : null}
        {tab === 'priority' ? (
          <EntityOptionTable
            title={t('workspaces.entity.priority')}
            rows={prioritiesToRows(props.draft.priorities)}
            disabled={busy}
            onChange={(rows) =>
              props.setDraft({
                ...props.draft,
                priorities: rowsToPriorities(rows, props.draft.priorities),
              })
            }
          />
        ) : null}
        {tab === 'tags' ? (
          <ArtifactTagTable
            title={t('workspaces.entity.artifactTags')}
            rows={props.draft.artifact_tags}
            disabled={busy}
            onChange={(artifact_tags) =>
              props.setDraft({ ...props.draft, artifact_tags })
            }
          />
        ) : null}
      </SettingsSectionCard>

      <SettingsPageActions
        dirty={props.dirty}
        busy={busy}
        onSave={() =>
          props.save((d) => {
            applyArtifactTagCatalog(d.artifact_tags)
            onChangeEntityConfig({
              stages: d.stages,
              item_types: d.item_types,
              statuses: d.statuses,
              priorities: d.priorities,
            })
          })
        }
        onCancel={props.cancel}
      />
    </div>
  )
}
