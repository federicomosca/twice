import { useMemo } from 'react'
import type { WorkspaceSettings } from '../db/types'
import type { WorkspaceMode } from '../lib/workspaceModePref'
import { parseWorkspaceEntityConfig } from '../lib/workspaceEntityConfig'
import { useI18n } from '../hooks/useI18n'
import type { MessageKey } from '../lib/i18n'
import {
  IconExport,
  IconImport,
  IconWorkspace,
} from './KindIcons'
import { PaneBackNav } from './PaneBackNav'
import { SettingsChipGroup } from './SettingsChips'
import { SettingsPageActions, SettingsSectionCard, SettingsSections, useSectionDraft } from './settingsSection'
import {
  AutoBackupSection,
  useAutoBackupDraft,
  VaultSettingsBackupSection,
} from './VaultBackupSection'
import { VaultEncryptSection } from './VaultEncryptSection'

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
  custom_stage: boolean
  custom_type: boolean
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
      hintKey: MessageKey
    }
  | {
      kind: 'nav'
      key: 'nav_pipeline' | 'nav_learn' | 'nav_calendar'
      label: string
      hintKey: MessageKey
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
    custom_stage: entity.custom_stage,
    custom_type: entity.custom_type,
  }
  const custom = useSectionDraft(savedCustom)
  const auto = useAutoBackupDraft()
  const nav = useSectionDraft(savedNav)
  const project = useSectionDraft(savedProject)
  const tema = useSectionDraft(savedTema)

  const entityDirty = project.dirty || tema.dirty || custom.dirty
  const pageDirty = nav.dirty || entityDirty || auto.dirty
  const savePage = () => {
    if (nav.dirty) nav.save((d) => onChange(d))
    if (entityDirty) {
      // One patch for Project + Tema + Custom: separate saves would overwrite each other.
      const patch = { ...project.draft, ...tema.draft, ...custom.draft }
      if (project.dirty) project.save(() => {})
      if (tema.dirty) tema.save(() => {})
      if (custom.dirty) custom.save(() => {})
      onChangeEntityConfig(patch)
    }
    if (auto.dirty) auto.save()
  }
  const cancelPage = () => {
    nav.cancel()
    project.cancel()
    tema.cancel()
    custom.cancel()
    auto.cancel()
  }

  /** Order: Time tracking, Pipeline, Learn, Accounts, Calendar. */
  const featureRows: FeatureRow[] = [
    {
      kind: 'paired',
      key: 'show_time_tracking',
      pairedNav: 'nav_time',
      label: t('workspaces.timeTracking'),
      hintKey: 'workspaces.nav.timeHint',
    },
    {
      kind: 'nav',
      key: 'nav_pipeline',
      label: t('workspaces.nav.pipeline'),
      hintKey: 'workspaces.nav.pipelineHint',
    },
    {
      kind: 'nav',
      key: 'nav_learn',
      label: t('workspaces.nav.learn'),
      hintKey: 'workspaces.nav.learnHint',
    },
    {
      kind: 'paired',
      key: 'accounts_enabled',
      pairedNav: 'nav_accounts',
      label: t('workspaces.accounts'),
      hintKey: 'workspaces.nav.accountsHint',
    },
    {
      kind: 'nav',
      key: 'nav_calendar',
      label: t('workspaces.nav.calendar'),
      hintKey: 'workspaces.nav.calendarHint',
    },
  ]

  const projectToggles: Array<{
    key: 'project_urls' | 'project_local_paths' | 'project_documents'
    label: string
  }> = [
    { key: 'project_urls', label: t('workspaces.entity.projectUrls') },
    {
      key: 'project_local_paths',
      label: t('workspaces.entity.projectLocalPaths'),
    },
    {
      key: 'project_documents',
      label: t('workspaces.entity.projectDocuments'),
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
            label: t('workspaces.navAdditional'),
            dirty: nav.dirty,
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
                title={t('workspaces.navAdditional')}
                showActions={false}
              >
                {featureRows.map((row) => (
                  <div key={String(row.key)} className="workspaces-nav-toggle-row">
                    <div className="workspaces-nav-toggle-copy">
                      <span className="workspaces-nav-toggle-label">{row.label}</span>
                    </div>
                    <SettingsChipGroup
                      label={row.label}
                      value={Boolean(nav.draft[row.key])}
                      disabled={busy}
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
                      options={
                        [
                          { value: true, label: t('common.on') },
                          { value: false, label: t('common.off') },
                        ] as const
                      }
                    />
                  </div>
                ))}
              </SettingsSectionCard>
              </>
            ),
          },
          {
            id: 'project',
            label: t('workspaces.entity.project'),
            dirty: project.dirty,
            content: (
              <>
              <SettingsSectionCard
                title={t('workspaces.entity.project')}
                showActions={false}
              >
                {projectToggles.map((row) => (
                  <div key={row.key} className="workspaces-nav-toggle-row">
                    <div className="workspaces-nav-toggle-copy">
                      <span className="workspaces-nav-toggle-label">{row.label}</span>
                    </div>
                    <SettingsChipGroup
                      label={row.label}
                      value={Boolean(project.draft[row.key])}
                      disabled={busy}
                      onChange={(on) =>
                        project.setDraft({ ...project.draft, [row.key]: on })
                      }
                      options={
                        [
                          { value: true, label: t('common.on') },
                          { value: false, label: t('common.off') },
                        ] as const
                      }
                    />
                  </div>
                ))}
              </SettingsSectionCard>
              </>
            ),
          },
          {
            id: 'tema',
            label: t('workspaces.entity.tema'),
            dirty: tema.dirty || custom.dirty,
            content: (
              <>
              <SettingsSectionCard
                title={t('workspaces.entity.tema')}
                showActions={false}
              >
                <div className="workspaces-nav-toggle-row">
                  <div className="workspaces-nav-toggle-copy">
                    <span className="workspaces-nav-toggle-label">
                      {t('workspaces.entity.dueDates')}
                    </span>
                  </div>
                  <SettingsChipGroup
                    label={t('workspaces.entity.dueDates')}
                    value={tema.draft.tema_due_dates}
                    disabled={busy}
                    onChange={(on) =>
                      tema.setDraft({ ...tema.draft, tema_due_dates: on })
                    }
                    options={
                      [
                        { value: true, label: t('common.on') },
                        { value: false, label: t('common.off') },
                      ] as const
                    }
                  />
                </div>
                <div className="workspaces-nav-toggle-row">
                  <div className="workspaces-nav-toggle-copy">
                    <span className="workspaces-nav-toggle-label">
                      {t('workspaces.entity.priority')}
                    </span>
                  </div>
                  <SettingsChipGroup
                    label={t('workspaces.entity.priority')}
                    value={tema.draft.tema_priority}
                    disabled={busy}
                    onChange={(on) =>
                      tema.setDraft({ ...tema.draft, tema_priority: on })
                    }
                    options={
                      [
                        { value: true, label: t('common.on') },
                        { value: false, label: t('common.off') },
                      ] as const
                    }
                  />
                </div>
              </SettingsSectionCard>
              <SettingsSectionCard
                title={t('workspaces.entity.customFields')}
                showActions={false}
              >
                {(
                  [
                    ['custom_stage', t('workspaces.entity.customStage')],
                    ['custom_type', t('workspaces.entity.customType')],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className="workspaces-nav-toggle-row">
                    <div className="workspaces-nav-toggle-copy">
                      <span className="workspaces-nav-toggle-label">{label}</span>
                    </div>
                    <SettingsChipGroup
                      label={label}
                      value={custom.draft[key]}
                      disabled={busy}
                      onChange={(on) => custom.setDraft({ ...custom.draft, [key]: on })}
                      options={
                        [
                          { value: true, label: t('common.on') },
                          { value: false, label: t('common.off') },
                        ] as const
                      }
                    />
                  </div>
                ))}
              </SettingsSectionCard>
              </>
            ),
          },
          {
            id: 'data',
            label: t('settings.data'),
            content: (
              <>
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
              {onSettingsRestored && onFlash ? (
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
                </>
              ) : null}
              </>
            ),
          },
          {
            id: 'security',
            label: t('settings.encrypt'),
            content: (
              <>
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
              </>
            ),
          },
        ]}
      />
      <SettingsPageActions
        dirty={pageDirty}
        busy={busy}
        onSave={savePage}
        onCancel={cancelPage}
      />
    </div>
  )
}
