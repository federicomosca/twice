import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import {
  applyArtifactTagCatalog,
  getVaultEntityConfig,
  listArtifactTags,
  updateVaultEntityConfig,
  type ArtifactTagEdit,
} from '../../db/vaultConfig'
import { errorDetail } from '../../lib/errors'
import { tr } from '../../lib/i18n/tr'
import type { LabeledOption } from '../../lib/vaultEntityConfig'
import { IconPropertiesEditor } from '../common/KindIcons'
import { ArtifactTagTable, OptionTable } from './OptionTables'
import { SettingBlock } from './SettingBlock'
import { SettingsPageActions } from './SettingsSections'
import { useDraft } from './useDraft'
import { PageHeader } from '../common/PageHeader'

const TABS = [
  { id: 'stages', label: 'Stages' },
  { id: 'item_types', label: 'Types' },
  { id: 'statuses', label: 'Statuses' },
  { id: 'priorities', label: 'Priority' },
  { id: 'tags', label: 'Artifact tags' },
] as const

type Tab = (typeof TABS)[number]

/** What the stages, types, statuses and priorities of the vault are called. */
export function PropertiesEditorView() {
  const { vault, refresh, flash } = useApp()
  const { stages, item_types, statuses, priorities } = getVaultEntityConfig()
  const [tab, setTab] = useState<Tab>(TABS[0])
  const { draft, patch, dirty, save, cancel } = useDraft({
    stages,
    item_types,
    statuses,
    priorities,
    tags: listArtifactTags().map((t): ArtifactTagEdit => ({ origin: t, label: t })),
  })

  return (
    <div className="pane vaults-pane vault-settings-pane">
      <PageHeader
        title={tr('Properties Editor')}
        help="properties"
        kind={tr('Properties Editor')}
        kindIcon={<IconPropertiesEditor className="kind-icon" />}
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
          />
        )}
      </SettingBlock>

      <SettingsPageActions
        dirty={dirty}
        busy={vault.busy}
        onSave={() =>
          save(({ tags, ...labels }) => {
            try {
              applyArtifactTagCatalog(tags)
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
