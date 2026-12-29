import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { countBehindSwitch, type HidingSwitch } from '../../db/sections'
import { getVaultEntityConfig, updateVaultEntityConfig } from '../../db/vaultConfig'
import {
  IconExport,
  IconImport,
  IconVaultSettings,
} from '../common/KindIcons'
import { ConfirmDialog } from '../dialogs/ConfirmDialog'
import { KnowledgeTemplatesSection } from '../knowledge/KnowledgeTemplatesSection'
import { CreateFolderDialog } from '../dialogs/CreateFolderDialog'
import { AutoBackupSection } from './AutoBackupSection'
import { DashboardSection } from './DashboardSection'
import { PeopleSection } from './PeopleSection'
import { SettingBlock, SwitchRow } from './SettingBlock'
import { useBackupDraft } from './useBackupDraft'
import { SettingsFileSection } from './SettingsFileSection'
import { SettingsPageActions, SettingsSections } from './SettingsSections'
import { useDraft } from './useDraft'
import { useTeamDraft } from './useTeamDraft'
import { VaultEncryptSection } from './VaultEncryptSection'
import { VaultSecurityStatus } from './VaultSecurityStatus'
import { VaultsView } from './VaultsView'
import { tr } from '../../lib/i18n/tr'
import { PageHeader } from '../common/PageHeader'

type VaultSwitch =
  | HidingSwitch
  | 'project_urls'
  | 'project_local_paths'
  | 'project_documents'
  | 'topic_custom_stage'
  | 'topic_custom_type'
  | 'item_custom_stage'
  | 'item_custom_type'
type Switch<Key = VaultSwitch> = { key: Key; label: string; hint: string }

const PROJECT_SWITCHES: Switch[] = [
  { key: 'project_urls', label: 'URLs', hint: 'Web links on the project page.' },
  { key: 'project_local_paths', label: 'Local paths', hint: 'Folders on this PC.' },
  { key: 'project_documents', label: 'Documents', hint: 'Files attached to the project.' },
]

const TOPIC_SWITCHES: Switch<HidingSwitch>[] = [
  { key: 'topic_due_dates', label: 'Due dates', hint: 'Start and due dates, shown in Calendar.' },
  { key: 'topic_priority', label: 'Priority', hint: 'Priority on Topics, inherited by new Items.' },
]

const CUSTOM_SWITCHES: Switch[] = [
  { key: 'topic_custom_stage', label: 'Topic · custom stage', hint: 'Free-text stage on Topics.' },
  { key: 'topic_custom_type', label: 'Topic · custom type', hint: 'Free-text type on Topics.' },
  {
    key: 'item_custom_stage',
    label: 'Item · custom stage',
    hint: 'Free-text stage on Items, and the Custom column on the Pipeline.',
  },
  { key: 'item_custom_type', label: 'Item · custom type', hint: 'Free-text type on Items.' },
]

const SWITCHES = [...PROJECT_SWITCHES, ...TOPIC_SWITCHES, ...CUSTOM_SWITCHES]

/** Settings of the open vault. What its properties are called is in the Properties Editor. */
export function VaultSettingsView() {
  const { vault, refresh } = useApp()
  const { busy } = vault
  const entity = getVaultEntityConfig()

  const backup = useBackupDraft()
  const team = useTeamDraft()
  const switches = useDraft(
    Object.fromEntries(SWITCHES.map(({ key }) => [key, entity[key]])) as Record<VaultSwitch, boolean>,
  )
  const changed = (rows: Switch[]) => rows.some(({ key }) => switches.draft[key] !== entity[key])

  const commitPage = () => {
    if (switches.dirty) {
      switches.save(updateVaultEntityConfig)
      refresh()
    }
    if (backup.dirty) backup.save()
    if (team.dirty) team.save()
  }
  /** Switches being turned off that would hide saved data, waiting for a yes. */
  const [hiding, setHiding] = useState<string | null>(null)
  const hiddenData = () =>
    TOPIC_SWITCHES.filter(({ key }) => entity[key] && !switches.draft[key])
      .map(({ key, label }) => ({ label: tr(label), count: countBehindSwitch(key) }))
      .filter((s) => s.count > 0)
      .map((s) => `${s.label}: ${s.count}`)
      .join(', ')
  // Nothing is saved while a chosen folder is missing or wrong.
  const savePage = async () => {
    if (!(await backup.checkFolder()) || !(await team.checkFolder())) return
    const hidden = hiddenData()
    if (hidden) setHiding(hidden)
    else commitPage()
  }
  const cancelPage = () => {
    switches.cancel()
    backup.cancel()
    team.cancel()
  }

  const switchRows = (rows: Switch[]) =>
    rows.map(({ key, label, hint }) => (
      <SwitchRow
        key={key}
        label={tr(label)}
        hint={tr(hint)}
        value={switches.draft[key]}
        disabled={busy}
        onChange={(on) => switches.patch({ [key]: on })}
      />
    ))

  return (
    <div className="pane">
      <PageHeader
        title={tr('Vault settings')}
        help="vaultSettings"
        kind={tr('Vault settings')}
        kindIcon={<IconVaultSettings className="kind-icon" />}
      />

      <SettingsSections
        sections={[
          {
            id: 'vaults',
            label: tr('Vaults'),
            instant: true,
            content: <VaultsView />,
          },
          {
            id: 'project',
            label: tr('Project'),
            dirty: changed(PROJECT_SWITCHES),
            content: (
              <SettingBlock
                title={tr('Project Settings')}
                hint={tr('For new projects. Those you already have stay as they are: change them on their page.')}
                hideTitle
              >
                {switchRows(PROJECT_SWITCHES)}
              </SettingBlock>
            ),
          },
          {
            id: 'topic',
            label: tr('Topic & Item'),
            dirty: changed([...TOPIC_SWITCHES, ...CUSTOM_SWITCHES]),
            content: (
              <>
                <SettingBlock title={tr('Topic Settings')} hideTitle>
                  {switchRows(TOPIC_SWITCHES)}
                </SettingBlock>
                <SettingBlock title={tr('Custom stage & type')}>
                  {switchRows(CUSTOM_SWITCHES)}
                </SettingBlock>
              </>
            ),
          },
          {
            id: 'knowledge',
            label: tr('Knowledge'),
            instant: true,
            content: <KnowledgeTemplatesSection />,
          },
          {
            id: 'team',
            label: tr('Team'),
            dirty: team.dirty,
            content: (
              <>
                <PeopleSection team={team} />
                <DashboardSection team={team} />
              </>
            ),
          },
          {
            id: 'security',
            label: tr('Security'),
            instant: true,
            content: (
              <>
                <VaultSecurityStatus />
                <VaultEncryptSection key={vault.active.id} />
              </>
            ),
          },
          {
            id: 'data',
            label: tr('Data'),
            dirty: backup.dirty,
            content: (
              <>
                <SettingsFileSection />
                <AutoBackupSection backup={backup} />
                <SettingBlock title={tr('Import / Export')}>
                  <div className="vaults-io-actions">
                    <button
                      type="button"
                      className="ghost"
                      disabled={busy}
                      onClick={() => void vault.exportFile()}
                    >
                      <IconExport className="kind-icon" />
                      {tr('Export')}
                    </button>
                    <button
                      type="button"
                      className="ghost"
                      disabled={busy}
                      onClick={vault.importFile}
                    >
                      <IconImport className="kind-icon" />
                      {tr('Import')}
                    </button>
                  </div>
                </SettingBlock>
              </>
            ),
          },
        ]}
      />
      <SettingsPageActions
        dirty={switches.dirty || backup.dirty || team.dirty}
        busy={busy}
        onSave={() => void savePage()}
        onCancel={cancelPage}
      />
      {hiding ? (
        <ConfirmDialog
          title={tr('Hide saved data?')}
          message={tr('Turning this off hides saved data ({0}). Nothing is deleted: turn it back on to see it again.', hiding)}
          confirmLabel={tr('Save')}
          danger={false}
          onCancel={() => setHiding(null)}
          onConfirm={() => {
            setHiding(null)
            commitPage()
          }}
        />
      ) : null}
      <CreateFolderDialog folder={backup.folder} onCreated={() => void savePage()} />
      <CreateFolderDialog folder={team.folder} onCreated={() => void savePage()} />
    </div>
  )
}
