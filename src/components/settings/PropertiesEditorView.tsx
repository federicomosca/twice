import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import {
  applyArtifactTagCatalog,
  getWorkspaceEntityConfig,
  listArtifactTags,
  updateWorkspaceEntityConfig,
  type ArtifactTagEdit,
} from '../../db/vaultConfig'
import { errorDetail } from '../../lib/errors'
import { tr } from '../../lib/i18n/tr'
import type { LabeledOption } from '../../lib/workspaceEntityConfig'
import { IconPropertiesEditor } from '../common/KindIcons'
import { ArtifactTagTable, OptionTable } from './OptionTables'
import { PageHelp } from '../common/PageHelp'
import { PaneBackNav } from '../common/PaneBackNav'
import { SettingsPageActions, SettingsSectionCard, useSectionDraft } from './settingsSection'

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
  const { stages, item_types, statuses, priorities } = getWorkspaceEntityConfig()
  const [tab, setTab] = useState<Tab>(TABS[0])
  const { draft, setDraft, dirty, save, cancel } = useSectionDraft({
    stages,
    item_types,
    statuses,
    priorities,
    tags: listArtifactTags().map((t): ArtifactTagEdit => ({ origin: t, label: t })),
  })

  return (
    <div className="pane workspaces-pane workspace-settings-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Properties Editor')}
            kindIcon={<IconPropertiesEditor className="kind-icon" />}
            fallback={{ kind: 'workspace-settings' }}
          />
          <div className="page-title">
            <h1>{tr('Properties Editor')}</h1>
            <PageHelp page="properties" />
          </div>
        </div>
      </header>

      <SettingsSectionCard title={tr('Properties Editor')} hideHeading>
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
            onChange={(tags) => setDraft({ ...draft, tags })}
          />
        ) : (
          <OptionTable
            title={tr(tab.label)}
            options={draft[tab.id] as LabeledOption[]}
            disabled={vault.busy}
            onChange={(options) => setDraft({ ...draft, [tab.id]: options })}
          />
        )}
      </SettingsSectionCard>

      <SettingsPageActions
        dirty={dirty}
        busy={vault.busy}
        onSave={() =>
          save(({ tags, ...labels }) => {
            try {
              applyArtifactTagCatalog(tags)
              updateWorkspaceEntityConfig(labels)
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
