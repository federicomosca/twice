import { useState, type ReactNode } from 'react'
import { countVaultSwitchData } from '../db/vaultConfig'
import type { WorkspaceEntityConfig } from '../lib/workspaceEntityConfig'
import {
  IconExport,
  IconImport,
  IconWorkspaceSettings,
} from './KindIcons'
import { ConfirmDialog } from './ConfirmDialog'
import { ManualTemplatesSection } from './ManualTemplatesSection'
import { PaneBackNav } from './PaneBackNav'
import { SettingsChipGroup } from './SettingsChips'
import { SettingsPageActions, SettingsSectionCard, SettingsSections, useSectionDraft } from './settingsSection'
import {
  AutoBackupSection,
  useAutoBackupDraft,
  VaultSettingsBackupSection,
} from './VaultBackupSection'
import { DashboardSection, PeopleSection, useTeamDraft } from './TeamSection'
import { VaultEncryptSection } from './VaultEncryptSection'
import { VaultSecurityStatus } from './VaultSecurityStatus'
import { tr } from '../lib/i18n/tr'
import { PageHelp } from './PageHelp'

type Props = {
  workspaceName: string
  entity: WorkspaceEntityConfig
  busy?: boolean
  /** The vault list, shown as the first section. */
  vaultsSection: ReactNode
  onChangeEntityConfig: (
    patch: Partial<WorkspaceEntityConfig>,
  ) => void
  onBack: () => void
  backLabel?: string
  onExport?: () => void
  onImport?: () => void
  /** Encryption was turned on or off: the lock of the app follows it. */
  onEncryptionChange: () => void
  /** Reload settings after a restore from a settings backup file. */
  onSettingsRestored?: () => void
  onFlash?: (message: string, openPath?: string) => void
}

type ProjectDraft = {
  project_urls: boolean
  project_local_paths: boolean
  project_documents: boolean
}

type CustomDraft = {
  tema_custom_stage: boolean
  tema_custom_type: boolean
  item_custom_stage: boolean
  item_custom_type: boolean
}

type TemaDraft = {
  tema_due_dates: boolean
  tema_priority: boolean
}

/** One label + short caption on the left, On / Off on the right. */
function ToggleRow({
  label,
  hint,
  value,
  disabled,
  onChange,
}: {
  label: string
  hint?: string
  value: boolean
  disabled?: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <div className="workspaces-nav-toggle-row">
      <div className="workspaces-nav-toggle-copy">
        <span className="workspaces-nav-toggle-label">{label}</span>
        {hint ? (
          <span className="muted small workspaces-nav-toggle-hint">{hint}</span>
        ) : null}
      </div>
      <SettingsChipGroup
        label={label}
        value={value}
        disabled={disabled}
        onChange={onChange}
        options={
          [
            { value: true, label: tr('On') },
            { value: false, label: tr('Off') },
          ] as const
        }
      />
    </div>
  )
}

/**
 * Settings for the active vault — features, nav, and Project / Tema
 * toggles. Entity label tables live on Properties Editor.
 */
export function WorkspaceSettingsView({
  workspaceName,
  entity,
  busy = false,
  vaultsSection,
  onChangeEntityConfig,
  onBack,
  backLabel = 'Home',
  onExport,
  onImport,
  onEncryptionChange,
  onSettingsRestored,
  onFlash,
}: Props) {

  const savedProject: ProjectDraft = {
    project_urls: entity.project_urls,
    project_local_paths: entity.project_local_paths,
    project_documents: entity.project_documents,
  }
  const savedTema: TemaDraft = {
    tema_due_dates: entity.tema_due_dates,
    tema_priority: entity.tema_priority,
  }
  const savedCustom: CustomDraft = {
    tema_custom_stage: entity.tema_custom_stage,
    tema_custom_type: entity.tema_custom_type,
    item_custom_stage: entity.item_custom_stage,
    item_custom_type: entity.item_custom_type,
  }
  const custom = useSectionDraft(savedCustom)
  const auto = useAutoBackupDraft()
  const team = useTeamDraft()
  const project = useSectionDraft(savedProject)
  const tema = useSectionDraft(savedTema)

  const entityDirty = project.dirty || tema.dirty || custom.dirty
  const pageDirty = entityDirty || auto.dirty || team.dirty
  const commitPage = () => {
    if (entityDirty) {
      // One patch for every entity section: separate saves would overwrite each other.
      const patch = {
        ...project.draft,
        ...tema.draft,
        ...custom.draft,
      }
      if (project.dirty) project.save(() => {})
      if (tema.dirty) tema.save(() => {})
      if (custom.dirty) custom.save(() => {})
      onChangeEntityConfig(patch)
    }
    if (auto.dirty) auto.save()
    if (team.dirty) team.save()
  }
  /** Switches being turned off that would hide saved data, waiting for a yes. */
  const [hiding, setHiding] = useState<string | null>(null)
  const hiddenData = () => {
    const switches = [
      ['project_urls', tr('URLs')],
      ['project_local_paths', tr('Local paths')],
      ['project_documents', tr('Documents')],
      ['tema_due_dates', tr('Due dates')],
      ['tema_priority', tr('Priority')],
    ] as const
    const draft = { ...project.draft, ...tema.draft }
    return switches
      .filter(([key]) => entity[key] && !draft[key])
      .map(([key, label]) => ({ label, count: countVaultSwitchData(key) }))
      .filter((s) => s.count > 0)
      .map((s) => `${s.label}: ${s.count}`)
      .join(', ')
  }
  // Nothing is saved while a chosen folder is missing or wrong.
  const savePage = async () => {
    if (!(await auto.checkFolder()) || !(await team.checkFolder())) return
    const hidden = hiddenData()
    if (hidden) setHiding(hidden)
    else commitPage()
  }
  const cancelPage = () => {
    project.cancel()
    tema.cancel()
    custom.cancel()
    auto.cancel()
    team.cancel()
  }

  const projectToggles: Array<{
    key: 'project_urls' | 'project_local_paths' | 'project_documents'
    label: string
    hint: string
  }> = [
    {
      key: 'project_urls',
      label: tr('URLs'),
      hint: tr('Web links on the project page.'),
    },
    {
      key: 'project_local_paths',
      label: tr('Local paths'),
      hint: tr('Folders on this PC.'),
    },
    {
      key: 'project_documents',
      label: tr('Documents'),
      hint: tr('Files attached to the project.'),
    },
  ]

  const customToggles: Array<{
    key: keyof CustomDraft
    label: string
    hint: string
  }> = [
    {
      key: 'tema_custom_stage',
      label: tr('Topic · custom stage'),
      hint: tr('Free-text stage on Topics.'),
    },
    {
      key: 'tema_custom_type',
      label: tr('Topic · custom type'),
      hint: tr('Free-text type on Topics.'),
    },
    {
      key: 'item_custom_stage',
      label: tr('Item · custom stage'),
      hint: tr('Free-text stage on Items, and the Custom column on the Pipeline.'),
    },
    {
      key: 'item_custom_type',
      label: tr('Item · custom type'),
      hint: tr('Free-text type on Items.'),
    },
  ]

  return (
    <div className="pane workspaces-pane workspace-settings-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={tr('Vault settings')}
            kindIcon={<IconWorkspaceSettings className="kind-icon" />}
            backLabel={backLabel}
            onBack={onBack}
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
            content: vaultsSection,
          },
          {
            id: 'project',
            label: tr('Project'),
            dirty: project.dirty,
            content: (
              <SettingsSectionCard
                title={tr('Project Settings')}
                showActions={false}
                hideHeading
              >
                {projectToggles.map((row) => (
                  <ToggleRow
                    key={row.key}
                    label={row.label}
                    hint={row.hint}
                    value={Boolean(project.draft[row.key])}
                    disabled={busy}
                    onChange={(on) =>
                      project.setDraft({ ...project.draft, [row.key]: on })
                    }
                  />
                ))}
              </SettingsSectionCard>
            ),
          },
          {
            id: 'tema',
            label: tr('Topic & Item'),
            dirty: tema.dirty || custom.dirty,
            content: (
              <>
                <SettingsSectionCard
                  title={tr('Topic Settings')}
                  showActions={false}
                  hideHeading
                >
                  <ToggleRow
                    label={tr('Due dates')}
                    hint={tr('Start and due dates, shown in Calendar.')}
                    value={tema.draft.tema_due_dates}
                    disabled={busy}
                    onChange={(on) =>
                      tema.setDraft({ ...tema.draft, tema_due_dates: on })
                    }
                  />
                  <ToggleRow
                    label={tr('Priority')}
                    hint={tr('Priority on Topics, inherited by new Items.')}
                    value={tema.draft.tema_priority}
                    disabled={busy}
                    onChange={(on) =>
                      tema.setDraft({ ...tema.draft, tema_priority: on })
                    }
                  />
                </SettingsSectionCard>
                <SettingsSectionCard
                  title={tr('Custom stage & type')}
                  showActions={false}
                >
                  {customToggles.map((row) => (
                    <ToggleRow
                      key={row.key}
                      label={row.label}
                      hint={row.hint}
                      value={custom.draft[row.key]}
                      disabled={busy}
                      onChange={(on) =>
                        custom.setDraft({ ...custom.draft, [row.key]: on })
                      }
                    />
                  ))}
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
            content: onFlash ? (
              <>
                <PeopleSection busy={busy} onFlash={onFlash} controller={team} />
                <DashboardSection
                  busy={busy}
                  onFlash={onFlash}
                  controller={team}
                />
              </>
            ) : null,
          },
          {
            id: 'security',
            label: tr('Security'),
            instant: true,
            content: (
              <>
                <VaultSecurityStatus />
                <SettingsSectionCard
                  title={tr('Encrypt data')}
                  showActions={false}
                  hideHeading
                >
                  <VaultEncryptSection
                    workspaceName={workspaceName}
                    busy={busy}
                    onEncryptionChange={onEncryptionChange}
                  />
                </SettingsSectionCard>
              </>
            ),
          },
          {
            id: 'data',
            label: tr('Data'),
            dirty: auto.dirty,
            content:
              onSettingsRestored && onFlash ? (
                <>
                  <VaultSettingsBackupSection
                    busy={busy}
                    onSettingsRestored={onSettingsRestored}
                    onFlash={onFlash}
                  />
                  <AutoBackupSection
                    busy={busy}
                    onFlash={onFlash}
                    controller={auto}
                  />
                <SettingsSectionCard
                  title={tr('Import / Export')}
                  showActions={false}
                >
                  <div className="workspaces-io-actions">
                    {onExport ? (
                      <button
                        type="button"
                        className="ghost"
                        disabled={busy}
                        onClick={onExport}
                      >
                        <IconExport className="kind-icon" />
                        {tr('Export')}
                      </button>
                    ) : null}
                    {onImport ? (
                      <button
                        type="button"
                        className="ghost"
                        disabled={busy}
                        onClick={onImport}
                      >
                        <IconImport className="kind-icon" />
                        {tr('Import')}
                      </button>
                    ) : null}
                  </div>
                </SettingsSectionCard>
                </>
              ) : null,
          },
        ]}
      />
      <SettingsPageActions
        dirty={pageDirty}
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
