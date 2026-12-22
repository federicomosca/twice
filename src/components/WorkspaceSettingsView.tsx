import { useMemo } from 'react'
import type { WorkspaceSettings } from '../db/types'
import type { WorkspaceMode } from '../lib/workspaceModePref'
import { parseWorkspaceEntityConfig } from '../lib/workspaceEntityConfig'
import { useI18n } from '../hooks/useI18n'
import {
  IconExport,
  IconImport,
  IconWorkspace,
} from './KindIcons'
import { ConfirmDialog } from './ConfirmDialog'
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
import { VaultLockSettings } from './VaultLockSettings'
import { VaultSecurityStatus } from './VaultSecurityStatus'

type Props = {
  workspaceName: string
  settings: WorkspaceSettings
  busy?: boolean
  workspaceMode?: WorkspaceMode
  onChange: (patch: Partial<WorkspaceSettings>) => void
  onChangeEntityConfig: (
    patch: Partial<ReturnType<typeof parseWorkspaceEntityConfig>>,
  ) => void
  onBack: () => void
  backLabel?: string
  onExport?: () => void
  onImport?: () => void
  onOpenWorkspaces?: () => void
  onEncryptionChange?: (encrypted: boolean) => void
  /** Reload settings after a restore from a settings backup file. */
  onSettingsRestored?: () => void
  onFlash?: (message: string, openPath?: string) => void
}

type NavDraft = {
  show_time_tracking: boolean
  nav_time: boolean
  nav_pipeline: boolean
  nav_learn: boolean
  accounts_enabled: boolean
  nav_accounts: boolean
  nav_calendar: boolean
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

type FeatureRow =
  | {
      kind: 'paired'
      key: 'show_time_tracking' | 'accounts_enabled'
      pairedNav: 'nav_time' | 'nav_accounts'
      label: string
      hint: string
    }
  | {
      kind: 'nav'
      key: 'nav_pipeline' | 'nav_learn' | 'nav_calendar'
      label: string
      hint: string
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
  const { t } = useI18n()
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
            { value: true, label: t('common.on') },
            { value: false, label: t('common.off') },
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
  settings,
  busy = false,
  workspaceMode = 'single',
  onChange,
  onChangeEntityConfig,
  onBack,
  backLabel = 'Home',
  onExport,
  onImport,
  onOpenWorkspaces,
  onEncryptionChange,
  onSettingsRestored,
  onFlash,
}: Props) {
  const { t } = useI18n()
  const entity = useMemo(
    () => parseWorkspaceEntityConfig(settings.entity_config_json),
    [settings.entity_config_json],
  )
  const multi = workspaceMode === 'multi'

  const savedNav: NavDraft = {
    show_time_tracking: settings.show_time_tracking,
    nav_time: settings.nav_time,
    nav_pipeline: settings.nav_pipeline,
    nav_learn: settings.nav_learn,
    accounts_enabled: settings.accounts_enabled,
    nav_accounts: settings.nav_accounts,
    nav_calendar: settings.nav_calendar,
  }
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
  const savedCore = { core_only: entity.core_only }

  const core = useSectionDraft(savedCore)
  const custom = useSectionDraft(savedCustom)
  const auto = useAutoBackupDraft()
  const team = useTeamDraft()
  const nav = useSectionDraft(savedNav)
  const project = useSectionDraft(savedProject)
  const tema = useSectionDraft(savedTema)

  const entityDirty = project.dirty || tema.dirty || custom.dirty || core.dirty
  const pageDirty = nav.dirty || entityDirty || auto.dirty || team.dirty
  const commitPage = () => {
    if (nav.dirty) nav.save((d) => onChange(d))
    if (entityDirty) {
      // One patch for every entity section: separate saves would overwrite each other.
      const patch = {
        ...project.draft,
        ...tema.draft,
        ...custom.draft,
        ...core.draft,
      }
      if (project.dirty) project.save(() => {})
      if (tema.dirty) tema.save(() => {})
      if (custom.dirty) custom.save(() => {})
      if (core.dirty) core.save(() => {})
      onChangeEntityConfig(patch)
    }
    if (auto.dirty) auto.save()
    if (team.dirty) team.save()
  }
  // Nothing is saved while the backup folder is missing or wrong.
  const savePage = async () => {
    if (await auto.checkFolder()) commitPage()
  }
  const cancelPage = () => {
    nav.cancel()
    project.cancel()
    tema.cancel()
    custom.cancel()
    core.cancel()
    auto.cancel()
    team.cancel()
  }

  const coreOnly = core.draft.core_only

  /** Order: Time tracking, Pipeline, Learn, Accounts, Calendar. */
  const featureRows: FeatureRow[] = [
    {
      kind: 'paired',
      key: 'show_time_tracking',
      pairedNav: 'nav_time',
      label: t('workspaces.timeTracking'),
      hint: 'Timer and the Time page.',
    },
    {
      kind: 'nav',
      key: 'nav_pipeline',
      label: t('workspaces.nav.pipeline'),
      hint: 'Finished components waiting for release.',
    },
    {
      kind: 'nav',
      key: 'nav_learn',
      label: t('workspaces.nav.learn'),
      hint: 'Lessons and books you learnt.',
    },
    {
      kind: 'paired',
      key: 'accounts_enabled',
      pairedNav: 'nav_accounts',
      label: t('workspaces.accounts'),
      hint: 'Group projects by client.',
    },
    {
      kind: 'nav',
      key: 'nav_calendar',
      label: t('workspaces.nav.calendar'),
      hint: 'Calendar of Topics and Items.',
    },
  ]

  const projectToggles: Array<{
    key: 'project_urls' | 'project_local_paths' | 'project_documents'
    label: string
    hint: string
  }> = [
    {
      key: 'project_urls',
      label: t('workspaces.entity.projectUrls'),
      hint: 'Web links on the project page.',
    },
    {
      key: 'project_local_paths',
      label: t('workspaces.entity.projectLocalPaths'),
      hint: 'Folders on this PC.',
    },
    {
      key: 'project_documents',
      label: t('workspaces.entity.projectDocuments'),
      hint: 'Files attached to the project.',
    },
  ]

  const customToggles: Array<{
    key: keyof CustomDraft
    label: string
    hint: string
  }> = [
    {
      key: 'tema_custom_stage',
      label: 'Topic · custom stage',
      hint: 'Free-text stage on Topics.',
    },
    {
      key: 'tema_custom_type',
      label: 'Topic · custom type',
      hint: 'Free-text type on Topics.',
    },
    {
      key: 'item_custom_stage',
      label: 'Item · custom stage',
      hint: 'Free-text stage on Items, and the Custom column on the Pipeline.',
    },
    {
      key: 'item_custom_type',
      label: 'Item · custom type',
      hint: 'Free-text type on Items.',
    },
  ]

  return (
    <div className="pane workspaces-pane workspace-settings-pane">
      <header className="pane-header">
        <div>
          <PaneBackNav
            kind={t('workspaces.settings')}
            kindIcon={<IconWorkspace className="kind-icon" />}
            backLabel={backLabel}
            onBack={onBack}
          />
          <h1>{t('workspaces.settings')}</h1>
        </div>
      </header>

      <SettingsSections
        sections={[
          {
            id: 'features',
            label: 'Features',
            dirty: nav.dirty || core.dirty,
            content: (
              <>
                {multi && onOpenWorkspaces ? (
                  <SettingsSectionCard
                    title={t('workspaces.manageVaults')}
                    showActions={false}
                  >
                    <button
                      type="button"
                      className="ghost"
                      disabled={busy}
                      onClick={onOpenWorkspaces}
                    >
                      {t('workspaces.manageVaults')}
                    </button>
                  </SettingsSectionCard>
                ) : null}
                <SettingsSectionCard
                  title="Features"
                  showActions={false}
                  hideHeading
                >
                  <ToggleRow
                    label="Keep core features only"
                    hint="Hide Time, Pipeline, Calendar, Learn and Accounts."
                    value={coreOnly}
                    disabled={busy}
                    onChange={(on) => core.setDraft({ core_only: on })}
                  />
                  {featureRows.map((row) => (
                    <ToggleRow
                      key={String(row.key)}
                      label={row.label}
                      hint={row.hint}
                      value={Boolean(nav.draft[row.key])}
                      disabled={busy || coreOnly}
                      onChange={(on) => {
                        if (row.kind === 'paired') {
                          nav.setDraft({
                            ...nav.draft,
                            [row.key]: on,
                            [row.pairedNav]: on,
                          })
                          return
                        }
                        nav.setDraft({ ...nav.draft, [row.key]: on })
                      }}
                    />
                  ))}
                </SettingsSectionCard>
              </>
            ),
          },
          {
            id: 'project',
            label: 'Project',
            dirty: project.dirty,
            content: (
              <SettingsSectionCard
                title={t('workspaces.entity.project')}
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
            label: 'Topic & Item',
            dirty: tema.dirty || custom.dirty,
            content: (
              <>
                <SettingsSectionCard
                  title={t('workspaces.entity.tema')}
                  showActions={false}
                  hideHeading
                >
                  <ToggleRow
                    label={t('workspaces.entity.dueDates')}
                    hint="Start and due dates, shown in Calendar."
                    value={tema.draft.tema_due_dates}
                    disabled={busy}
                    onChange={(on) =>
                      tema.setDraft({ ...tema.draft, tema_due_dates: on })
                    }
                  />
                  <ToggleRow
                    label={t('workspaces.entity.priority')}
                    hint="Priority on Topics, inherited by new Items."
                    value={tema.draft.tema_priority}
                    disabled={busy}
                    onChange={(on) =>
                      tema.setDraft({ ...tema.draft, tema_priority: on })
                    }
                  />
                </SettingsSectionCard>
                <SettingsSectionCard
                  title="Custom stage & type"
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
            id: 'team',
            label: 'Team',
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
            label: 'Security',
            instant: true,
            content: (
              <>
                <VaultSecurityStatus />
                <SettingsSectionCard
                  title={t('settings.encrypt')}
                  showActions={false}
                  hideHeading
                >
                  <VaultEncryptSection
                    workspaceName={workspaceName}
                    busy={busy}
                    onEncryptionChange={onEncryptionChange}
                  />
                </SettingsSectionCard>
                <VaultLockSettings />
              </>
            ),
          },
          {
            id: 'data',
            label: 'Data',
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
                  title={t('nav.importExport')}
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
                        {t('workspaces.export')}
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
                        {t('workspaces.import')}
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
      {auto.missing ? (
        <ConfirmDialog
          title="Create the folder?"
          message={`This folder does not exist: ${auto.missing.folder}`}
          confirmLabel="Create"
          danger={false}
          onCancel={auto.dismissMissing}
          onConfirm={() =>
            void auto.createMissing().then((ok) => {
              if (ok) commitPage()
            })
          }
        />
      ) : null}
    </div>
  )
}
