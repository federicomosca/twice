import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import {
  countVaultSwitchData,
  getWorkspaceEntityConfig,
  updateWorkspaceEntityConfig,
  type HidingSwitch,
} from '../../db/vaultConfig'
import {
  IconExport,
  IconImport,
  IconWorkspaceSettings,
} from '../common/KindIcons'
import { ConfirmDialog } from '../dialogs/ConfirmDialog'
import { ManualTemplatesSection } from '../knowledge/ManualTemplatesSection'
import { PaneBackNav } from '../common/PaneBackNav'
import { SettingsPageActions, SettingsSectionCard, SettingsSections, useSectionDraft } from './settingsSection'
import { AutoBackupSection, useAutoBackupDraft } from './AutoBackupSection'
import { SettingsFileSection } from './SettingsFileSection'
import { DashboardSection, PeopleSection, useTeamDraft } from './TeamSection'
import { ToggleRow } from '../common/ToggleRow'
import { VaultEncryptSection } from './VaultEncryptSection'
import { VaultSecurityStatus } from './VaultSecurityStatus'
import { WorkspacesView } from './WorkspacesView'
import { tr } from '../../lib/i18n/tr'
import { PageHelp } from '../common/PageHelp'

type VaultSwitch =
  | HidingSwitch
  | 'tema_custom_stage'
  | 'tema_custom_type'
  | 'item_custom_stage'
  | 'item_custom_type'
type SwitchRow<Key = VaultSwitch> = { key: Key; label: string; hint: string }

const PROJECT_SWITCHES: SwitchRow<HidingSwitch>[] = [
  { key: 'project_urls', label: 'URLs', hint: 'Web links on the project page.' },
  { key: 'project_local_paths', label: 'Local paths', hint: 'Folders on this PC.' },
  { key: 'project_documents', label: 'Documents', hint: 'Files attached to the project.' },
]

const TOPIC_SWITCHES: SwitchRow<HidingSwitch>[] = [
  { key: 'tema_due_dates', label: 'Due dates', hint: 'Start and due dates, shown in Calendar.' },
  { key: 'tema_priority', label: 'Priority', hint: 'Priority on Topics, inherited by new Items.' },
]

const CUSTOM_SWITCHES: SwitchRow[] = [
  { key: 'tema_custom_stage', label: 'Topic · custom stage', hint: 'Free-text stage on Topics.' },
  { key: 'tema_custom_type', label: 'Topic · custom type', hint: 'Free-text type on Topics.' },
  {
    key: 'item_custom_stage',
    label: 'Item · custom stage',
    hint: 'Free-text stage on Items, and the Custom column on the Pipeline.',
  },
  { key: 'item_custom_type', label: 'Item · custom type', hint: 'Free-text type on Items.' },
]

const SWITCHES = [...PROJECT_SWITCHES, ...TOPIC_SWITCHES, ...CUSTOM_SWITCHES]

/** Settings of the open vault. What its properties are called is in the Properties Editor. */
export function WorkspaceSettingsView() {
  const { vault, refresh } = useApp()
  const { busy } = vault
  const entity = getWorkspaceEntityConfig()

  const auto = useAutoBackupDraft()
  const team = useTeamDraft()
  const switches = useSectionDraft(
    Object.fromEntries(SWITCHES.map(({ key }) => [key, entity[key]])) as Record<VaultSwitch, boolean>,
  )
  const changed = (rows: SwitchRow[]) => rows.some(({ key }) => switches.draft[key] !== entity[key])

  const commitPage = () => {
    if (switches.dirty) {
      switches.save(updateWorkspaceEntityConfig)
      refresh()
    }
    if (auto.dirty) auto.save()
    if (team.dirty) team.save()
  }
  /** Switches being turned off that would hide saved data, waiting for a yes. */
  const [hiding, setHiding] = useState<string | null>(null)
  const hiddenData = () =>
    [...PROJECT_SWITCHES, ...TOPIC_SWITCHES]
      .filter(({ key }) => entity[key] && !switches.draft[key])
      .map(({ key, label }) => ({ label: tr(label), count: countVaultSwitchData(key) }))
      .filter((s) => s.count > 0)
      .map((s) => `${s.label}: ${s.count}`)
      .join(', ')
  // Nothing is saved while a chosen folder is missing or wrong.
  const savePage = async () => {
    if (!(await auto.checkFolder()) || !(await team.checkFolder())) return
    const hidden = hiddenData()
    if (hidden) setHiding(hidden)
    else commitPage()
  }
  const cancelPage = () => {
    switches.cancel()
    auto.cancel()
    team.cancel()
  }

  const switchRows = (rows: SwitchRow[]) =>
    rows.map(({ key, label, hint }) => (
      <ToggleRow
        key={key}
        label={tr(label)}
        hint={tr(hint)}
        value={switches.draft[key]}
        disabled={busy}
        onChange={(on) => switches.setDraft({ ...switches.draft, [key]: on })}
      />
    ))

  return (
    <div className="pane workspaces-pane workspace-settings-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Vault settings')}
            kindIcon={<IconWorkspaceSettings className="kind-icon" />}
          />
          <div className="page-title">
            <h1>{tr('Vault settings')}</h1>
            <PageHelp page="vaultSettings" />
          </div>
        </div>
      </header>

      <SettingsSections
        sections={[
          {
            id: 'vaults',
            label: tr('Vaults'),
            instant: true,
            content: <WorkspacesView />,
          },
          {
            id: 'project',
            label: tr('Project'),
            dirty: changed(PROJECT_SWITCHES),
            content: (
              <SettingsSectionCard title={tr('Project Settings')} hideHeading>
                {switchRows(PROJECT_SWITCHES)}
              </SettingsSectionCard>
            ),
          },
          {
            id: 'tema',
            label: tr('Topic & Item'),
            dirty: changed([...TOPIC_SWITCHES, ...CUSTOM_SWITCHES]),
            content: (
              <>
                <SettingsSectionCard title={tr('Topic Settings')} hideHeading>
                  {switchRows(TOPIC_SWITCHES)}
                </SettingsSectionCard>
                <SettingsSectionCard title={tr('Custom stage & type')}>
                  {switchRows(CUSTOM_SWITCHES)}
                </SettingsSectionCard>
              </>
            ),
          },
          {
            id: 'knowledge',
            label: tr('Knowledge'),
            instant: true,
            content: <ManualTemplatesSection />,
          },
          {
            id: 'team',
            label: tr('Team'),
            dirty: team.dirty,
            content: (
              <>
                <PeopleSection controller={team} />
                <DashboardSection controller={team} />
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
                <SettingsSectionCard title={tr('Encrypt data')} hideHeading>
                  <VaultEncryptSection
                    workspaceName={vault.active.name}
                    busy={busy}
                    onEncryptionChange={refresh}
                  />
                </SettingsSectionCard>
              </>
            ),
          },
          {
            id: 'data',
            label: tr('Data'),
            dirty: auto.dirty,
            content: (
              <>
                <SettingsFileSection />
                <AutoBackupSection controller={auto} />
              <SettingsSectionCard title={tr('Import / Export')}>
                <div className="workspaces-io-actions">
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
              </SettingsSectionCard>
              </>
            ),
          },
        ]}
      />
      <SettingsPageActions
        dirty={switches.dirty || auto.dirty || team.dirty}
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
      {auto.missing ? (
        <ConfirmDialog
          title={tr('Create the folder?')}
          message={tr('This folder does not exist: {0}', auto.missing)}
          confirmLabel={tr('Create')}
          danger={false}
          onCancel={auto.dismissMissing}
          onConfirm={() =>
            void auto.createMissing().then((ok) => {
              if (ok) void savePage()
            })
          }
        />
      ) : null}
      {team.folderCheck.missing ? (
        <ConfirmDialog
          title={tr('Create the folder?')}
          message={tr('This folder does not exist: {0}', team.folderCheck.missing)}
          confirmLabel={tr('Create')}
          danger={false}
          onCancel={team.folderCheck.dismiss}
          onConfirm={() =>
            void team.folderCheck.create().then((ok) => {
              if (ok) void savePage()
            })
          }
        />
      ) : null}
    </div>
  )
}
