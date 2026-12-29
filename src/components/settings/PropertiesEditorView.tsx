import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import {
  applyArtifactTagCatalog,
  getVaultEntityConfig,
  listArtifactTags,
  renameCustom,
  updateVaultEntityConfig,
  type ArtifactTagEdit,
} from '../../db/vaultConfig'
import { errorDetail } from '../../lib/errors'
import { tr } from '../../lib/i18n/tr'
import type { LabeledOption } from '../../lib/vaultEntityConfig'
import { ArtifactTagTable, OptionTable } from './OptionTables'
import { SettingBlock } from './SettingBlock'
import { SettingsPageActions } from './SettingsSections'
import { useDraft } from './useDraft'
import { PageHeader } from '../common/PageHeader'

const TABS = [
  { id: 'stages', label: 'Stages', custom: 'custom_stage' },
  { id: 'item_types', label: 'Types', custom: 'custom_type' },
  { id: 'statuses', label: 'Statuses' },
  { id: 'priorities', label: 'Priority' },
  { id: 'tags', label: 'Artifact tags' },
] as const

type Tab = (typeof TABS)[number]

/** What the stages, types, statuses and priorities of the vault are called. */
export function PropertiesEditorView() {
  const { vault, refresh, flash } = useApp()
  const config = getVaultEntityConfig()
  const [tab, setTab] = useState<Tab>(TABS[0])
  const { draft, patch, dirty, save, cancel } = useDraft({
    stages: config.stages,
    item_types: config.item_types,
    statuses: config.statuses,
    priorities: config.priorities,
    custom_stage: config.custom_stage ?? '',
    custom_type: config.custom_type ?? '',
    tags: listArtifactTags().map((t): ArtifactTagEdit => ({ origin: t, label: t })),
  })

  return (
    <div className="pane">
      <PageHeader
        title={tr('Properties Editor')}
        help="properties"
        fallback={{ kind: 'vault-settings' }}
      />

      <SettingBlock title={tr('Properties Editor')} hideTitle>
        <div className="properties-tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t}
              className={tab === t ? 'on' : ''}
              onClick={() => setTab(t)}
            >
              {tr(t.label)}
            </button>
          ))}
        </div>
        {tab.id === 'tags' ? (
          <ArtifactTagTable
            title={tr(tab.label)}
            rows={draft.tags}
            disabled={vault.busy}
            onChange={(tags) => patch({ tags })}
          />
        ) : (
          <OptionTable
            title={tr(tab.label)}
            options={draft[tab.id] as LabeledOption[]}
            disabled={vault.busy}
            onChange={(options) => patch({ [tab.id]: options })}
            custom={
              'custom' in tab
                ? { name: draft[tab.custom], onRename: (name) => patch({ [tab.custom]: name }) }
                : undefined
            }
          />
        )}
      </SettingBlock>

      <SettingsPageActions
        dirty={dirty}
        busy={vault.busy}
        onSave={() =>
          save(({ tags, custom_stage, custom_type, ...labels }) => {
            try {
              applyArtifactTagCatalog(tags)
              renameCustom('stage', custom_stage)
              renameCustom('type', custom_type)
              updateVaultEntityConfig(labels)
            } catch (err) {
              flash(errorDetail(err))
            }
            refresh()
          })
        }
        onCancel={cancel}
      />
    </div>
  )
}
