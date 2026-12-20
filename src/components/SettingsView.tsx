import { useEffect, useState } from 'react'
import { getStorageKey } from '../db/client'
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
import { useOpenAtLogin } from '../hooks/useOpenAtLogin'
import { useI18n } from '../hooks/useI18n'
import { useOfficeArrivalPrompt } from '../hooks/useOfficeArrivalPrompt'
import { useOpenOnCreate } from '../hooks/useOpenOnCreate'
import { useSpellcheck } from '../hooks/useSpellcheck'
import { useWorkspaceMode } from '../hooks/useWorkspaceMode'
import { requestTutorialStart } from '../lib/tutorialPref'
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
import { SettingsChipGroup } from './SettingsChips'

type Props = {
  onBack: () => void
  theme: ThemeMode
  onThemeChange: (mode: ThemeMode) => void
  /** Notify the shell badge when a manual check finds (or clears) an update. */
  onUpdateCheckResult?: (result: UpdateCheckResult) => void
  /** Active vault settings — filters default-page options. */
  workspaceSettings?: WorkspaceSettings
}

export function SettingsView({
  onBack,
  theme,
  onThemeChange,
  onUpdateCheckResult,
  workspaceSettings,
}: Props) {
  const { lang, t } = useI18n()
  const { spellcheck, setSpellcheck } = useSpellcheck()
  const { openOnCreate, setOpenOnCreate } = useOpenOnCreate()
  const { closeBehavior, setCloseBehavior } = useCloseBehavior()
  const { officeArrivalPrompt, setOfficeArrivalPrompt } =
    useOfficeArrivalPrompt()
  const { defaultPage, setDefaultPage } = useDefaultPage()
  const { workspaceMode, setWorkspaceMode } = useWorkspaceMode()
  const { idleTaskbarFlash, setIdleTaskbarFlash } = useIdleTaskbarFlash()
  const { openAtLogin, setOpenAtLogin } = useOpenAtLogin()
  const [loadMsg, setLoadMsg] = useState<string | null>(null)
  const [dataDir, setDataDir] = useState<string | null>(null)
  const [logPath, setLogPath] = useState<string | null>(null)
  const [appVersion, setAppVersion] = useState('…')
  const [checkOnStartup, setCheckOnStartup] = useState(() => loadCheckOnStartup())
  const [updateBusy, setUpdateBusy] = useState(false)
  const [updateMsg, setUpdateMsg] = useState<string | null>(null)
  const [exportBusy, setExportBusy] = useState(false)
  const [exportAllEncrypt, setExportAllEncrypt] = useState(() =>
    loadExportAllEncryptPref(),
  )
  const [exportPasswordOpen, setExportPasswordOpen] = useState(false)
  const [exportPasswordError, setExportPasswordError] = useState<string | null>(
    null,
  )
  const [pendingUpdate, setPendingUpdate] = useState<UpdateCheckResult | null>(
    null,
  )
  const desktop = isDesktopApp()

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
      setUpdateMsg(`Up to date (v${result.currentVersion}).`)
    } else if (result.status === 'available') {
      setUpdateMsg(
        `Update available: v${result.version} (current v${result.currentVersion}).`,
      )
    } else if (result.status === 'error') {
      setUpdateMsg(
        `Check failed: ${result.message}. Open Releases manually if needed.`,
      )
    }
    setUpdateBusy(false)
  }

  const runInstallUpdate = async () => {
    setUpdateBusy(true)
    setUpdateMsg('Downloading and installing…')
    const result = await installAppUpdate()
    if (!result.ok) {
      setUpdateMsg(`Install failed: ${result.message}`)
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
      for (const w of workspaces) {
        let content: string | null = null
        let filename: string
        if (w.id === active.id) {
          const file = await exportWorkspaceDumpAsync()
          content = file.content
          filename = file.filename
        } else if (desktop) {
          content = await loadDesktopDbDump(w.id)
          filename = `mtco-${w.id}-${stamp}.b64`
          if (content && content.trimStart().startsWith('{')) {
            filename = `mtco-${w.id}-${stamp}.mtcoenc.json`
          }
        } else {
          content = localStorage.getItem(vaultStorageKey(w.id))
          filename = `mtco-${w.id}-${stamp}.b64`
          if (content && content.trimStart().startsWith('{')) {
            filename = `mtco-${w.id}-${stamp}.mtcoenc.json`
          }
        }
        if (!content) continue
        if (wrap && !looksLikeEncryptedVault(content)) {
          content = await encryptPlainDump(content, wrap.key, wrap.meta)
          filename = `mtco-${w.id}-${stamp}.mtcoenc.json`
        }
        if (desktop) {
          await saveExportFile(filename, content)
        } else {
          downloadJsonFile(filename, content)
        }
        count += 1
      }
      setLoadMsg(
        count
          ? t('settings.exportAllDone').replace('{n}', String(count))
          : t('settings.exportAllEmpty'),
      )
    } catch (err) {
      setLoadMsg(err instanceof Error ? err.message : 'Export failed')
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
          <button type="button" className="linkish" onClick={onBack}>
            {t('settings.backWorkspace')}
          </button>
          <h1>{t('settings.title')}</h1>
        </div>
      </header>

      <div className="settings-one-col">
        <section className="moc-section" style={{ borderTop: 0, paddingTop: 0, marginTop: 0 }}>
          <div className="settings-block workspaces-settings-card">
            <h2>{t('settings.about')}</h2>
            <p className="muted small">
              <strong>TWICE</strong>
              {desktop ? (
                <>
                  {' '}
                  <code>v{appVersion}</code>
                </>
              ) : null}
              . {t('settings.aboutBody')}
            </p>
          </div>

          <div className="settings-block workspaces-settings-card">
            <h2>{t('settings.appearance')}</h2>
            <p className="muted small">{t('settings.appearanceHint')}</p>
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
            <h2>{t('settings.defaultPage')}</h2>
            <p className="muted small">{t('settings.defaultPageHint')}</p>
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

          <div className="settings-block workspaces-settings-card">
            <h2>{t('settings.replayTutorial')}</h2>
            <p className="muted small">{t('settings.replayTutorialHint')}</p>
            <button type="button" onClick={requestTutorialStart}>
              {t('settings.replayTutorialButton')}
            </button>
          </div>

          <div className="settings-block workspaces-settings-card">
            <h2>{t('settings.spellcheck')}</h2>
            <p className="muted small">{t('settings.spellcheckHint')}</p>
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

          <div className="settings-block workspaces-settings-card">
            <h2>{t('settings.openAtLogin')}</h2>
            <p className="muted small">{t('settings.openAtLoginHint')}</p>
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
              <p className="muted small">{t('settings.closeWindowHint')}</p>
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

          {desktop ? (
            <div className="settings-block workspaces-settings-card">
              <h2>{t('settings.updates')}</h2>
              <p className="muted small">
                App version <code>v{appVersion}</code>. Checks public GitHub Releases
                (signed installers; no token required). Or open Releases in the
                browser.
              </p>
              <div className="settings-data-actions">
                <button
                  type="button"
                  disabled={updateBusy}
                  onClick={() => void runUpdateCheck()}
                >
                  {updateBusy ? 'Checking…' : 'Check for updates'}
                </button>
                {pendingUpdate?.status === 'available' ? (
                  <button
                    type="button"
                    disabled={updateBusy}
                    onClick={() => void runInstallUpdate()}
                  >
                    Download &amp; install
                  </button>
                ) : null}
                <button type="button" className="ghost" onClick={openReleasesPage}>
                  Open Releases…
                </button>
              </div>
              {updateMsg ? <p className="muted small">{updateMsg}</p> : null}
              <p className="muted small" style={{ marginTop: '0.75rem' }}>
                Check on startup — quiet check when the desktop app opens.
              </p>
              <SettingsChipGroup
                label="Check on startup"
                value={checkOnStartup}
                onChange={(on) => {
                  setCheckOnStartup(on)
                  saveCheckOnStartup(on)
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

          <div className="settings-block workspaces-settings-card">
            <h2>{t('settings.data')}</h2>
            <p className="muted small">
              {desktop ? (
                <>
                  Each vault is a separate local store (sql.js dump under
                  AppData <code>workspaces/&lt;id&gt;</code>). Nothing is synced to
                  the cloud. Manage, encrypt, and import/export vaults from
                  Vault settings. Browser (Vite) localStorage is a separate
                  store.
                </>
              ) : (
                <>
                  Each vault is a separate store in this browser (
                  <code>localStorage</code> key{' '}
                  <code>{getStorageKey()}</code>). Registry:{' '}
                  <code>mtco.workspaces.v1</code>. Manage vaults from Vault
                  settings. Origin matters:{' '}
                  <code>http://127.0.0.1:5173</code> ≠{' '}
                  <code>http://localhost:5173</code>.
                </>
              )}
            </p>
            {desktop && dataDir ? (
              <p className="muted small">
                Data folder: <code>{dataDir}</code>
                <br />
                Active vault: <code>{getActiveWorkspace().name}</code>
                <br />
                Database file:{' '}
                <code>
                  workspaces\{workspaceFolderName(getActiveWorkspace().id)}
                  \mtco.sqlite.v5.b64
                </code>
                <br />
                Crash log:{' '}
                <code>{logPath ?? `${dataDir}\\mtco.log`}</code>
              </p>
            ) : null}

            <p className="muted small" style={{ marginTop: '1rem' }}>
              {t('settings.encryptAllHint')}
            </p>
            <SettingsChipGroup
              label={t('settings.encrypt')}
              value={exportAllEncrypt}
              onChange={(on) => {
                setExportAllEncrypt(on)
                saveExportAllEncryptPref(on)
              }}
              options={
                [
                  { value: true, label: t('common.on') },
                  { value: false, label: t('common.off') },
                ] as const
              }
            />
            <p className="muted small" style={{ marginTop: '1rem' }}>
              {t('settings.exportAllHint')}
            </p>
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
        </section>
      </div>
    </div>
  )
}
