import { useEffect, useState } from 'react'
import { isWorkspaceEncrypted } from '../db/client'
import {
  getDesktopDataDir,
  isDesktopApp,
  loadDesktopDbDump,
  saveExportFile,
} from '../db/desktopStore'
import {
  downloadJsonFile,
  exportWorkspaceDumpAsync,
} from '../db/exportJson'
import {
  getActiveWorkspace,
  listWorkspaces,
  vaultStorageKey,
  workspaceFolderName,
} from '../lib/workspaces'
import {
  checkForAppUpdate,
  getAppVersionLabel,
  installAppUpdate,
  openReleasesPage,
  type UpdateCheckResult,
} from '../lib/appUpdater'
import { getCrashLogPath } from '../lib/crashLog'
import {
  loadCheckOnStartup,
  saveCheckOnStartup,
} from '../lib/updaterPrefs'
import { useCloseBehavior } from '../hooks/useCloseBehavior'
import { useDefaultPage } from '../hooks/useDefaultPage'
import { useIdleTaskbarFlash } from '../hooks/useIdleTaskbarFlash'
import {
  IDLE_FLASH_MINUTES_OPTIONS,
  loadIdleFlashMinutesPref,
  saveIdleFlashMinutesPref,
} from '../lib/idleFlashMinutesPref'
import { IDLE_MINUTES, loadAutoLockPref, saveAutoLockPref } from '../lib/autoLockPref'
import { useOpenAtLogin } from '../hooks/useOpenAtLogin'
import { useI18n } from '../hooks/useI18n'
import { DurationFields } from './DurationFields'
import { useOfficeArrivalPrompt } from '../hooks/useOfficeArrivalPrompt'
import {
  loadOfficeMinutesPref,
  saveOfficeMinutesPref,
} from '../lib/officeHoursPref'
import { useOpenOnCreate } from '../hooks/useOpenOnCreate'
import { useSpellcheck } from '../hooks/useSpellcheck'
import { useWorkspaceMode } from '../hooks/useWorkspaceMode'
import {
  loadExportAllEncryptPref,
  saveExportAllEncryptPref,
} from '../lib/exportAllEncryptPref'
import {
  createCryptoFromPassword,
  encryptPlainDump,
  looksLikeEncryptedVault,
} from '../lib/vaultCrypto'
import { PasswordDialog } from './PasswordDialog'
import type { ThemeMode } from '../hooks/useTheme'
import type { CloseBehavior } from '../lib/closeBehaviorPref'
import {
  defaultPageLabel,
  DEFAULT_PAGE_OPTIONS,
} from '../lib/i18n'
import type { DefaultPageKind } from '../lib/defaultPagePref'
import type { WorkspaceMode } from '../lib/workspaceModePref'
import type { WorkspaceSettings } from '../db/types'
import {
  workspaceShowsAccountsNav,
  workspaceShowsTimeNav,
} from '../db/queries'
import { IconMoon, IconSun } from './KindIcons'
import {
  SettingsPageActions,
  SettingsSections,
  sameJson,
  useSectionDraft,
} from './settingsSection'
import { SettingsChipGroup } from './SettingsChips'
import { ShortcutSettings } from './ShortcutSettings'
import {
  defaultShortcuts,
  loadShortcuts,
  saveShortcuts,
} from '../lib/shortcutPref'
import { tr } from '../lib/i18n/tr'
import { PageHelp } from './PageHelp'
import { PaneBackNav } from './PaneBackNav'
import { useBoolPref } from '../hooks/useBoolPref'
import { pageHelpPref } from '../lib/pageHelp'

type Props = {
  onBack: () => void
  backLabel?: string
  theme: ThemeMode
  onThemeChange: (mode: ThemeMode) => void
  /** Notify the shell badge when a manual check finds (or clears) an update. */
  onUpdateCheckResult?: (result: UpdateCheckResult) => void
  /** Active vault settings — filters default-page options. */
  workspaceSettings?: WorkspaceSettings
}

export function SettingsView({
  onBack,
  backLabel = tr('Home'),
  theme: savedTheme,
  onThemeChange: applyTheme,
  onUpdateCheckResult,
  workspaceSettings,
}: Props) {
  const { lang, setLang, t } = useI18n()
  const { spellcheck: savedSpellcheck, setSpellcheck: applySpellcheck } =
    useSpellcheck()
  const { openOnCreate: savedOpenOnCreate, setOpenOnCreate: applyOpenOnCreate } =
    useOpenOnCreate()
  const { closeBehavior: savedCloseBehavior, setCloseBehavior: applyCloseBehavior } =
    useCloseBehavior()
  const {
    officeArrivalPrompt: savedOfficeArrival,
    setOfficeArrivalPrompt: applyOfficeArrival,
  } = useOfficeArrivalPrompt()
  const { defaultPage: savedDefaultPage, setDefaultPage: applyDefaultPage } =
    useDefaultPage()
  const { workspaceMode: savedWorkspaceMode, setWorkspaceMode: applyWorkspaceMode } =
    useWorkspaceMode()
  const { idleTaskbarFlash: savedIdleFlash, setIdleTaskbarFlash: applyIdleFlash } =
    useIdleTaskbarFlash()
  const { openAtLogin: savedOpenAtLogin, setOpenAtLogin: applyOpenAtLogin } =
    useOpenAtLogin()
  const [savedPageHelp, applyPageHelp] = useBoolPref(pageHelpPref)
  const [loadMsg, setLoadMsg] = useState<string | null>(null)
  const [dataDir, setDataDir] = useState<string | null>(null)
  const [logPath, setLogPath] = useState<string | null>(null)
  const [appVersion, setAppVersion] = useState('…')
  const [updateBusy, setUpdateBusy] = useState(false)
  const [updateMsg, setUpdateMsg] = useState<string | null>(null)
  const [exportBusy, setExportBusy] = useState(false)
  const [exportPasswordOpen, setExportPasswordOpen] = useState(false)
  const [exportPasswordError, setExportPasswordError] = useState<string | null>(
    null,
  )
  const [pendingUpdate, setPendingUpdate] = useState<UpdateCheckResult | null>(
    null,
  )
  const desktop = isDesktopApp()
  const [section, setSection] = useState('')

  // Every preference on this page is a draft: nothing applies until Save.
  const saved = {
    theme: savedTheme,
    lang,
    spellcheck: savedSpellcheck,
    openOnCreate: savedOpenOnCreate,
    closeBehavior: savedCloseBehavior,
    officeArrivalPrompt: savedOfficeArrival,
    officeMinutes: loadOfficeMinutesPref(),
    defaultPage: savedDefaultPage,
    workspaceMode: savedWorkspaceMode,
    idleTaskbarFlash: savedIdleFlash,
    idleFlashMinutes: loadIdleFlashMinutesPref(),
    lockOnWindows: loadAutoLockPref().onWindowsLock,
    lockIdleMinutes: loadAutoLockPref().idleMinutes,
    openAtLogin: savedOpenAtLogin,
    pageHelp: savedPageHelp,
    checkOnStartup: loadCheckOnStartup(),
    exportAllEncrypt: loadExportAllEncryptPref(),
    shortcuts: loadShortcuts(),
  }
  const prefs = useSectionDraft(saved)
  const [, bumpSaved] = useState(0)
  const {
    theme,
    spellcheck,
    openOnCreate,
    closeBehavior,
    officeArrivalPrompt,
    officeMinutes,
    defaultPage,
    workspaceMode,
    idleTaskbarFlash,
    idleFlashMinutes,
    lockOnWindows,
    lockIdleMinutes,
    openAtLogin,
    pageHelp,
    checkOnStartup,
    exportAllEncrypt,
    shortcuts,
  } = prefs.draft
  const patch = (next: Partial<typeof saved>) =>
    prefs.setDraft((d) => ({ ...d, ...next }))
  const onThemeChange = (v: ThemeMode) => patch({ theme: v })
  const setSpellcheck = (v: boolean) => patch({ spellcheck: v })
  const setOpenOnCreate = (v: boolean) => patch({ openOnCreate: v })
  const setCloseBehavior = (v: CloseBehavior) => patch({ closeBehavior: v })
  const setOfficeArrivalPrompt = (v: boolean) => patch({ officeArrivalPrompt: v })
  const setOfficeMinutes = (v: number) => patch({ officeMinutes: v })
  const setDefaultPage = (v: DefaultPageKind) => patch({ defaultPage: v })
  const setWorkspaceMode = (v: WorkspaceMode) => patch({ workspaceMode: v })
  const setIdleFlashMinutes = (v: number) => patch({ idleFlashMinutes: v })
  const setIdleTaskbarFlash = (v: boolean) => patch({ idleTaskbarFlash: v })
  const setOpenAtLogin = (v: boolean) => patch({ openAtLogin: v })
  const setPageHelp = (v: boolean) => patch({ pageHelp: v })
  // The “?” can be turned off from the notice while this page has a draft.
  useEffect(() => {
    patch({ pageHelp: savedPageHelp })
  }, [savedPageHelp])
  const setCheckOnStartup = (v: boolean) => patch({ checkOnStartup: v })
  const setExportAllEncrypt = (v: boolean) => patch({ exportAllEncrypt: v })
  const savePrefs = () =>
    prefs.save((d) => {
      if (d.theme !== saved.theme) applyTheme(d.theme)
      if (d.lang !== saved.lang) setLang(d.lang)
      if (d.spellcheck !== saved.spellcheck) applySpellcheck(d.spellcheck)
      if (d.openOnCreate !== saved.openOnCreate) applyOpenOnCreate(d.openOnCreate)
      if (d.closeBehavior && d.closeBehavior !== saved.closeBehavior)
        applyCloseBehavior(d.closeBehavior)
      if (d.officeArrivalPrompt !== saved.officeArrivalPrompt)
        applyOfficeArrival(d.officeArrivalPrompt)
      if (d.officeMinutes !== saved.officeMinutes) saveOfficeMinutesPref(d.officeMinutes)
      if (d.defaultPage !== saved.defaultPage) applyDefaultPage(d.defaultPage)
      if (d.workspaceMode !== saved.workspaceMode) applyWorkspaceMode(d.workspaceMode)
      if (
        d.lockOnWindows !== saved.lockOnWindows ||
        d.lockIdleMinutes !== saved.lockIdleMinutes
      )
        saveAutoLockPref({
          onWindowsLock: d.lockOnWindows,
          idleMinutes: d.lockIdleMinutes,
        })
      if (d.idleFlashMinutes !== saved.idleFlashMinutes)
        saveIdleFlashMinutesPref(d.idleFlashMinutes)
      if (d.idleTaskbarFlash !== saved.idleTaskbarFlash)
        applyIdleFlash(d.idleTaskbarFlash)
      if (d.openAtLogin !== saved.openAtLogin) applyOpenAtLogin(d.openAtLogin)
      if (d.pageHelp !== saved.pageHelp) applyPageHelp(d.pageHelp)
      if (d.checkOnStartup !== saved.checkOnStartup) saveCheckOnStartup(d.checkOnStartup)
      if (d.exportAllEncrypt !== saved.exportAllEncrypt)
        saveExportAllEncryptPref(d.exportAllEncrypt)
      saveShortcuts(d.shortcuts)
      bumpSaved((n) => n + 1)
    })

  useEffect(() => {
    if (!desktop) return
    void getDesktopDataDir().then(setDataDir)
    void getCrashLogPath().then(setLogPath)
    void getAppVersionLabel().then(setAppVersion)
  }, [desktop])

  const runUpdateCheck = async () => {
    setUpdateBusy(true)
    setUpdateMsg(null)
    setPendingUpdate(null)
    const result = await checkForAppUpdate()
    setPendingUpdate(result)
    onUpdateCheckResult?.(result)
    if (result.status === 'up-to-date') {
      setUpdateMsg(tr('Up to date (v{0}).', result.currentVersion))
    } else if (result.status === 'available') {
      setUpdateMsg(
        tr('Update available: v{0} (current v{1}).', result.version, result.currentVersion),
      )
    } else if (result.status === 'error') {
      setUpdateMsg(
        tr('Check failed: {0}. Open Releases manually if needed.', result.message),
      )
    }
    setUpdateBusy(false)
  }

  const runInstallUpdate = async () => {
    setUpdateBusy(true)
    setUpdateMsg(tr('Downloading and installing…'))
    const result = await installAppUpdate()
    if (!result.ok) {
      setUpdateMsg(tr('Install failed: {0}', result.message))
      setUpdateBusy(false)
    }
    // On success the app relaunches.
  }

  const exportAllWorkspaces = async (exportPassword?: string) => {
    setExportBusy(true)
    setLoadMsg(null)
    try {
      const workspaces = listWorkspaces()
      const active = getActiveWorkspace()
      const stamp = new Date().toISOString().slice(0, 10)
      const wrap =
        exportPassword && exportPassword.length > 0
          ? await createCryptoFromPassword(exportPassword)
          : null
      let count = 0
      const unreadable: string[] = []
      for (const w of workspaces) {
        let content: string | null = null
        let filename: string
        if (w.id === active.id) {
          const file = await exportWorkspaceDumpAsync()
          content = file.content
          filename = file.filename
        } else if (desktop) {
          try {
            content = await loadDesktopDbDump(w.id)
          } catch {
            unreadable.push(w.name)
            continue
          }
          filename = `twice-${w.id}-${stamp}.b64`
          if (content && content.trimStart().startsWith('{')) {
            filename = `twice-${w.id}-${stamp}.twiceenc.json`
          }
        } else {
          content = localStorage.getItem(vaultStorageKey(w.id))
          filename = `twice-${w.id}-${stamp}.b64`
          if (content && content.trimStart().startsWith('{')) {
            filename = `twice-${w.id}-${stamp}.twiceenc.json`
          }
        }
        if (!content) continue
        if (wrap && !looksLikeEncryptedVault(content)) {
          content = await encryptPlainDump(content, wrap.key, wrap.meta)
          filename = `twice-${w.id}-${stamp}.twiceenc.json`
        }
        if (desktop) {
          await saveExportFile(filename, content)
        } else {
          downloadJsonFile(filename, content)
        }
        count += 1
      }
      const done = count
        ? t('settings.exportAllDone').replace('{n}', String(count))
        : t('settings.exportAllEmpty')
      setLoadMsg(
        unreadable.length
          ? `${done} Not exported, could not be read: ${unreadable.join(', ')}.`
          : done,
      )
    } catch (err) {
      setLoadMsg(err instanceof Error ? err.message : tr('Export failed'))
    } finally {
      setExportBusy(false)
    }
  }

  const pageOptions = DEFAULT_PAGE_OPTIONS.filter((p) => {
    if (!workspaceSettings) return true
    if (p === 'timeline') return workspaceShowsTimeNav(workspaceSettings)
    if (p === 'pipeline') return workspaceSettings.nav_pipeline
    if (p === 'lessons') return workspaceSettings.nav_learn
    if (p === 'accounts') return workspaceShowsAccountsNav(workspaceSettings)
    if (p === 'calendar') return workspaceSettings.nav_calendar
    return true
  })

  return (
    <div className="pane settings-pane">
      {exportPasswordOpen ? (
        <PasswordDialog
          mode="exportAll"
          busy={exportBusy}
          error={exportPasswordError}
          onSubmit={(pw) => {
            setExportPasswordError(null)
            setExportPasswordOpen(false)
            void exportAllWorkspaces(pw)
          }}
          onCancel={() => {
            if (exportBusy) return
            setExportPasswordOpen(false)
            setExportPasswordError(null)
          }}
        />
      ) : null}
      <header className="pane-header">
        <div>
          <PaneBackNav backLabel={backLabel} onBack={onBack} />
          <div className="page-title">
            <h1>{t('settings.title')}</h1>
            <PageHelp page="settings" />
          </div>
        </div>
      </header>

      <div className="settings-one-col">
        <SettingsSections
          onSectionChange={setSection}
          sections={[
            {
              id: 'general',
              label: tr('General'),
              content: (
                <>
                <div className="settings-block workspaces-settings-card">
                  <h2>{t('settings.about')}</h2>
                  <p className="muted small">
                    <strong>{tr('TWICE')}</strong>
                    {desktop ? (
                      <>
                        {' '}
                        <code>v{appVersion}</code>
                      </>
                    ) : null}
                  </p>
                </div>
                <div className="settings-block workspaces-settings-card">
                  <h2>{t('settings.defaultPage')}</h2>
                  <div className="settings-select-field">
                    <select
                      aria-label={t('settings.defaultPage')}
                      value={
                        pageOptions.includes(defaultPage) ? defaultPage : 'schematic'
                      }
                      onChange={(e) =>
                        setDefaultPage(e.target.value as DefaultPageKind)
                      }
                    >
                      {pageOptions.map((page) => (
                        <option key={page} value={page}>
                          {defaultPageLabel(lang, page)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="settings-block workspaces-settings-card">
                  <h2>{t('settings.workspaceMode')}</h2>
                  <p className="muted small">{t('settings.workspaceModeHint')}</p>
                  <SettingsChipGroup
                    label={t('settings.workspaceMode')}
                    value={workspaceMode}
                    onChange={(next) => setWorkspaceMode(next as WorkspaceMode)}
                    options={
                      [
                        {
                          value: 'single' as WorkspaceMode,
                          label: t('settings.workspaceMode.single'),
                        },
                        {
                          value: 'multi' as WorkspaceMode,
                          label: t('settings.workspaceMode.multi'),
                        },
                      ] as const
                    }
                  />
                </div>
                <div className="settings-block workspaces-settings-card">
                  <h2>{t('settings.openOnCreate')}</h2>
                  <p className="muted small">{t('settings.openOnCreateHint')}</p>
                  <SettingsChipGroup
                    label={t('settings.openOnCreate')}
                    value={openOnCreate}
                    onChange={setOpenOnCreate}
                    options={
                      [
                        {
                          value: true,
                          label: t('common.on'),
                          title: t('settings.openOnCreate.onTitle'),
                        },
                        {
                          value: false,
                          label: t('common.off'),
                          title: t('settings.openOnCreate.offTitle'),
                        },
                      ] as const
                    }
                  />
                </div>
                </>
              ),
            },
            {
              id: 'appearance',
              label: t('settings.appearance'),
              content: (
                <>
                <div className="settings-block workspaces-settings-card">
                  <h2>{t('settings.theme')}</h2>
                  <div
                    className="settings-chips"
                    role="radiogroup"
                    aria-label={t('settings.appearance')}
                  >
                    {(
                      [
                        {
                          value: 'light' as ThemeMode,
                          label: t('common.light'),
                          Icon: IconSun,
                        },
                        {
                          value: 'dark' as ThemeMode,
                          label: t('common.dark'),
                          Icon: IconMoon,
                        },
                      ] as const
                    ).map((opt) => {
                      const on = theme === opt.value
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          aria-label={opt.label}
                          title={opt.label}
                          className={
                            on
                              ? 'settings-chip settings-chip-icon on'
                              : 'settings-chip settings-chip-icon'
                          }
                          onClick={() => onThemeChange(opt.value)}
                        >
                          <opt.Icon className="kind-icon" />
                        </button>
                      )
                    })}
                  </div>
                </div>
                <div className="settings-block workspaces-settings-card">
                  <h2>{t('settings.language')}</h2>
                  <SettingsChipGroup
                    label={t('settings.language')}
                    value={prefs.draft.lang}
                    onChange={(v) => patch({ lang: v })}
                    options={[
                      { value: 'en', label: 'English' },
                      { value: 'it', label: 'Italiano' },
                    ]}
                  />
                </div>
                <div className="settings-block workspaces-settings-card">
                  <h2>{t('settings.spellcheck')}</h2>
                  <SettingsChipGroup
                    label={t('settings.spellcheck')}
                    value={spellcheck}
                    onChange={setSpellcheck}
                    options={
                      [
                        {
                          value: false,
                          label: t('common.off'),
                          title: t('settings.spellcheck.offTitle'),
                        },
                        {
                          value: true,
                          label: t('common.on'),
                          title: t('settings.spellcheck.onTitle'),
                        },
                      ] as const
                    }
                  />
                </div>
                </>
              ),
            },
            {
              id: 'behaviour',
              label: tr('Behaviour'),
              content: (
                <>
                <div className="settings-block workspaces-settings-card">
                  <h2>{t('settings.idleFlash')}</h2>
                  <p className="muted small">{t('settings.idleFlashHint')}</p>
                  <SettingsChipGroup
                    label={t('settings.idleFlash')}
                    value={idleTaskbarFlash}
                    onChange={setIdleTaskbarFlash}
                    options={
                      [
                        { value: true, label: t('common.on') },
                        { value: false, label: t('common.off') },
                      ] as const
                    }
                  />
                  {idleTaskbarFlash ? (
                    <div className="settings-select-field">
                      <label>
                        <span>{tr('Time without a timer')}</span>
                        <select
                          value={idleFlashMinutes}
                          onChange={(e) => setIdleFlashMinutes(Number(e.target.value))}
                        >
                          {IDLE_FLASH_MINUTES_OPTIONS.map((m) => (
                            <option key={m} value={m}>
                              {tr('{0} min', m)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  ) : null}
                </div>
                <div className="settings-block workspaces-settings-card">
                  <h2>{t('settings.officeArrival')}</h2>
                  <p className="muted small">{t('settings.officeArrivalHint')}</p>
                  <SettingsChipGroup
                    label={t('settings.officeArrival')}
                    value={officeArrivalPrompt}
                    onChange={setOfficeArrivalPrompt}
                    options={
                      [
                        { value: true, label: t('common.on') },
                        { value: false, label: t('common.off') },
                      ] as const
                    }
                  />
                  {officeArrivalPrompt ? (
                    <DurationFields
                      minutes={officeMinutes}
                      onChange={setOfficeMinutes}
                    />
                  ) : null}
                </div>
                <div className="settings-block workspaces-settings-card">
                  <h2>{tr('Help on every page')}</h2>
                  <p className="muted small">{tr('The “?” next to each page title.')}</p>
                  <SettingsChipGroup
                    label={tr('Help on every page')}
                    value={pageHelp}
                    onChange={setPageHelp}
                    options={
                      [
                        { value: true, label: t('common.on') },
                        { value: false, label: t('common.off') },
                      ] as const
                    }
                  />
                </div>
                <div className="settings-block workspaces-settings-card">
                  <h2>{t('settings.openAtLogin')}</h2>
                  <SettingsChipGroup
                    label={t('settings.openAtLogin')}
                    value={openAtLogin}
                    onChange={setOpenAtLogin}
                    options={
                      [
                        { value: true, label: t('common.on') },
                        { value: false, label: t('common.off') },
                      ] as const
                    }
                  />
                </div>
                {desktop ? (
                  <div className="settings-block workspaces-settings-card">
                    <h2>{t('settings.closeWindow')}</h2>
                    <SettingsChipGroup
                      label={t('settings.closeWindow')}
                      value={(closeBehavior ?? '') as CloseBehavior}
                      onChange={setCloseBehavior}
                      options={
                        [
                          {
                            value: 'background' as const,
                            label: t('settings.close.background'),
                            title: t('settings.close.backgroundTitle'),
                          },
                          {
                            value: 'quit' as const,
                            label: t('settings.close.quit'),
                            title: t('settings.close.quitTitle'),
                          },
                        ] as const
                      }
                    />
                  </div>
                ) : null}
                </>
              ),
            },
            {
              id: 'shortcuts',
              label: t('home.shortcuts'),
              dirty: !sameJson(shortcuts, saved.shortcuts),
              content: (
                <ShortcutSettings
                  value={shortcuts}
                  onChange={(next) => patch({ shortcuts: next })}
                />
              ),
            },
            {
              id: 'updates',
              label: t('settings.updates'),
              content: (
                <>
                {desktop ? (
                  <div className="settings-block workspaces-settings-card">
                    <h2>{t('settings.updates')}</h2>
                    <p className="muted small">{tr('App version ')}<code>v{appVersion}</code>
                    </p>
                    <div className="settings-data-actions">
                      <button
                        type="button"
                        disabled={updateBusy}
                        onClick={() => void runUpdateCheck()}
                      >
                        {updateBusy ? tr('Checking…') : tr('Check for updates')}
                      </button>
                      {pendingUpdate?.status === 'available' ? (
                        <button
                          type="button"
                          disabled={updateBusy}
                          onClick={() => void runInstallUpdate()}
                        >{tr('Download & install')}</button>
                      ) : null}
                      <button type="button" className="ghost" onClick={openReleasesPage}>{tr('Open Releases…')}</button>
                    </div>
                    {updateMsg ? <p className="muted small">{updateMsg}</p> : null}
                    <p className="muted small" style={{ marginTop: '0.75rem' }}>{tr('Check on startup')}</p>
                    <SettingsChipGroup
                      label={tr('Check on startup')}
                      value={checkOnStartup}
                      onChange={(on) => {
                        setCheckOnStartup(on)
                      }}
                      options={
                        [
                          { value: true, label: t('common.on') },
                          { value: false, label: t('common.off') },
                        ] as const
                      }
                    />
                  </div>
                ) : null}
                </>
              ),
            },
            {
              id: 'security',
              label: tr('Security'),
              content: (
                <>
                <div className="settings-block workspaces-settings-card">
                  <h2>{tr('Status')}</h2>
                  <ul className="muted small">
                    {listWorkspaces().map((w) => (
                      <li key={w.id}>
                        {w.name}: {isWorkspaceEncrypted(w.id) ? tr('encrypted') : tr('not encrypted')}
                      </li>
                    ))}
                  </ul>
                  <p className="muted small">{tr('Encryption and password are set in each vault’s settings, under Security.')}</p>
                </div>
                {desktop ? (
                  <div className="settings-block workspaces-settings-card">
                    <h2>{tr('Automatic lock')}</h2>
                    <p className="muted small">{tr('Applies to every encrypted vault. Vaults without encryption do not lock.')}</p>
                    <label className="vault-backup-row">
                      <input
                        type="checkbox"
                        checked={lockOnWindows}
                        onChange={(e) => patch({ lockOnWindows: e.target.checked })}
                      />
                      <span>{tr('Lock when Windows locks')}</span>
                    </label>
                    <p className="muted small">{tr('Lock after this long without using the PC:')}</p>
                    <SettingsChipGroup
                      label={tr('Lock after inactivity')}
                      value={String(lockIdleMinutes)}
                      onChange={(minutes) => patch({ lockIdleMinutes: Number(minutes) })}
                      options={IDLE_MINUTES.map((m) => ({
                        value: String(m),
                        label: m === 0 ? tr('Never') : tr('{0} min', m),
                      }))}
                    />
                  </div>
                ) : null}
                <div className="settings-block workspaces-settings-card">
                  <h2>{tr('Encrypt the all-vaults export')}</h2>
                  <SettingsChipGroup
                    label={tr('Encrypt the all-vaults export')}
                    value={exportAllEncrypt}
                    onChange={(on) => {
                      setExportAllEncrypt(on)
                    }}
                    options={
                      [
                        { value: true, label: t('common.on') },
                        { value: false, label: t('common.off') },
                      ] as const
                    }
                  />
                </div>
                </>
              ),
            },
            {
              id: 'data',
              label: t('settings.data'),
              content: (
                <>
                <div className="settings-block workspaces-settings-card">
                  <h2>{t('settings.data')}</h2>
                  {desktop && dataDir ? (
                    <p className="muted small">{tr('Data folder: ')}<code>{dataDir}</code>
                      <br />{tr('Active vault: ')}<code>{getActiveWorkspace().name}</code>
                      <br />{tr('Database file:')}{' '}
                      <code>{tr('workspaces\\')}{workspaceFolderName(getActiveWorkspace().id)}{tr('\\twice.sqlite.v5.b64')}</code>
                      <br />{tr('Crash log:')}{' '}
                      <code>{logPath ?? tr('{0}\\twice.log', dataDir)}</code>
                    </p>
                  ) : null}

                  <div className="settings-data-actions">
                    <button
                      type="button"
                      disabled={exportBusy}
                      onClick={() => {
                        if (exportAllEncrypt) {
                          setExportPasswordError(null)
                          setExportPasswordOpen(true)
                          return
                        }
                        void exportAllWorkspaces()
                      }}
                    >
                      {exportBusy
                        ? t('settings.exportAllBusy')
                        : t('settings.exportAll')}
                    </button>
                  </div>
                  {loadMsg ? <p className="muted small">{loadMsg}</p> : null}
                </div>
                </>
              ),
            },
          ]}
        />
      </div>
      <SettingsPageActions
        dirty={prefs.dirty}
        onSave={savePrefs}
        onCancel={prefs.cancel}
        start={
          section === 'shortcuts' ? (
            <button
              type="button"
              onClick={() => patch({ shortcuts: defaultShortcuts() })}
            >{tr('Restore defaults')}</button>
          ) : null
        }
      />
    </div>
  )
}
