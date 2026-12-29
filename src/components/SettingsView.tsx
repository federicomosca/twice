import { useEffect, useState } from 'react'
import { isWorkspaceEncrypted } from '../db/client'
import { getDesktopDataDir } from '../db/desktopStore'
import { exportAllVaults } from '../db/exportAllVaults'
import {
  type CloseBehavior,
  type DefaultPage,
  type ThemeMode,
  type WorkspaceMode,
  checkOnStartupPref,
  closeBehaviorPref,
  DEFAULT_PAGES,
  defaultPagePref,
  exportAllEncryptPref,
  IDLE_FLASH_MINUTES,
  IDLE_MINUTES,
  idleFlashMinutesPref,
  idleTaskbarFlashPref,
  languagePref,
  officeArrivalPref,
  officeMinutesPref,
  openAtLoginPref,
  openOnCreatePref,
  spellcheckPref,
  themePref,
  workspaceModePref,
} from '../lib/appPrefs'
import {
  checkForAppUpdate,
  getAppVersionLabel,
  installAppUpdate,
  openReleasesPage,
  type UpdateCheckResult,
} from '../lib/appUpdater'
import { autoLockPref } from '../lib/autoLockPref'
import { getCrashLogPath } from '../lib/crashLog'
import { isDesktopApp } from '../lib/desktop'
import { errorDetail } from '../lib/errors'
import { tr } from '../lib/i18n/tr'
import { navTitle } from '../lib/navLabel'
import { pageHelpPref } from '../lib/pageHelp'
import type { Pref } from '../lib/pref'
import { defaultShortcuts, shortcutsPref } from '../lib/shortcutPref'
import { getActiveWorkspace, listWorkspaces, workspaceFolderName } from '../lib/workspaces'
import { DurationFields } from './DurationFields'
import { IconMoon, IconSun } from './KindIcons'
import { PageHelp } from './PageHelp'
import { PaneBackNav } from './PaneBackNav'
import { PasswordDialog } from './PasswordDialog'
import { SettingsChipGroup } from './SettingsChips'
import {
  SettingsPageActions,
  SettingsSections,
  sameJson,
  useSectionDraft,
} from './settingsSection'
import { ShortcutSettings } from './ShortcutSettings'

/** What this page changes. A new choice goes in `appPrefs.ts`, then here. */
const PREFS = {
  theme: themePref,
  language: languagePref,
  spellcheck: spellcheckPref,
  openOnCreate: openOnCreatePref,
  closeBehavior: closeBehaviorPref,
  officeArrival: officeArrivalPref,
  officeMinutes: officeMinutesPref,
  defaultPage: defaultPagePref,
  workspaceMode: workspaceModePref,
  idleTaskbarFlash: idleTaskbarFlashPref,
  idleFlashMinutes: idleFlashMinutesPref,
  autoLock: autoLockPref,
  openAtLogin: openAtLoginPref,
  pageHelp: pageHelpPref,
  checkOnStartup: checkOnStartupPref,
  exportAllEncrypt: exportAllEncryptPref,
  shortcuts: shortcutsPref,
}
type Prefs = {
  [K in keyof typeof PREFS]: (typeof PREFS)[K] extends Pref<infer T> ? T : never
}
const PREF_NAMES = Object.keys(PREFS) as (keyof Prefs)[]

const loadPrefs = () =>
  Object.fromEntries(PREF_NAMES.map((name) => [name, PREFS[name].load()])) as Prefs

function savePrefs(next: Prefs): void {
  const saved = loadPrefs()
  for (const name of PREF_NAMES) {
    if (!sameJson(next[name], saved[name])) (PREFS[name] as Pref<unknown>).save(next[name])
  }
}

/** The page the app opens on, as the sidebar names it. */
function defaultPageLabel(page: DefaultPage): string {
  if (page === 'last') return tr('Last page')
  if (page === 'accounts') return tr('Accounts')
  if (page === 'projects') return tr('Projects')
  return navTitle({ kind: page })
}

const onOff = () => [
  { value: true, label: tr('On') },
  { value: false, label: tr('Off') },
]

type Props = {
  onBack: () => void
  backLabel?: string
  /** Notify the shell badge when a manual check finds (or clears) an update. */
  onUpdateCheckResult?: (result: UpdateCheckResult) => void
}

export function SettingsView({ onBack, backLabel = tr('Home'), onUpdateCheckResult }: Props) {
  const [saved, setSaved] = useState(loadPrefs)
  // Every preference on this page is a draft: nothing applies until Save.
  const prefs = useSectionDraft(saved)
  const { draft } = prefs
  const patch = (next: Partial<Prefs>) => prefs.setDraft((d) => ({ ...d, ...next }))
  // The “?” can be turned off from the notice while this page has a draft.
  useEffect(
    () =>
      pageHelpPref.subscribe(() => {
        setSaved(loadPrefs())
        patch({ pageHelp: pageHelpPref.load() })
      }),
    [],
  )
  const [loadMsg, setLoadMsg] = useState<string | null>(null)
  const [dataDir, setDataDir] = useState<string | null>(null)
  const [logPath, setLogPath] = useState<string | null>(null)
  const [appVersion, setAppVersion] = useState('…')
  const [updateBusy, setUpdateBusy] = useState(false)
  const [updateMsg, setUpdateMsg] = useState<string | null>(null)
  const [exportBusy, setExportBusy] = useState(false)
  const [exportPasswordOpen, setExportPasswordOpen] = useState(false)
  const [pendingUpdate, setPendingUpdate] = useState<UpdateCheckResult | null>(null)
  const desktop = isDesktopApp()
  const [section, setSection] = useState('')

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

  const runExportAll = async (password?: string) => {
    setExportBusy(true)
    setLoadMsg(null)
    try {
      const { saved: count, unreadable } = await exportAllVaults(password)
      setLoadMsg(
        [
          count
            ? tr('Exported {0} vault dump(s).', count)
            : tr('No vault dumps found to export.'),
          ...(unreadable.length
            ? [tr('Not exported, could not be read: {0}.', unreadable.join(', '))]
            : []),
        ].join(' '),
      )
    } catch (err) {
      setLoadMsg(errorDetail(err))
    } finally {
      setExportBusy(false)
    }
  }

  return (
    <div className="pane settings-pane">
      {exportPasswordOpen ? (
        <PasswordDialog
          mode="exportAll"
          onSubmit={(password) => {
            setExportPasswordOpen(false)
            void runExportAll(password)
          }}
          onCancel={() => setExportPasswordOpen(false)}
        />
      ) : null}
      <header className="pane-header">
        <div>
          <PaneBackNav backLabel={backLabel} onBack={onBack} />
          <div className="page-title">
            <h1>{tr('Settings')}</h1>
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
                  <h2>{tr('About')}</h2>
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
                  <h2>{tr('Open at start')}</h2>
                  <div className="settings-select-field">
                    <select
                      aria-label={tr('Open at start')}
                      value={draft.defaultPage}
                      onChange={(e) => patch({ defaultPage: e.target.value as DefaultPage })}
                    >
                      {DEFAULT_PAGES.map((page) => (
                        <option key={page} value={page}>
                          {defaultPageLabel(page)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="settings-block workspaces-settings-card">
                  <h2>{tr('Vault mode')}</h2>
                  <p className="muted small">{tr('Single: one vault. Multi: create and switch between vaults.')}</p>
                  <SettingsChipGroup
                    label={tr('Vault mode')}
                    value={draft.workspaceMode}
                    onChange={(workspaceMode) => patch({ workspaceMode })}
                    options={[
                    {
                      value: 'single' as WorkspaceMode,
                      label: tr('Single'),
                    },
                    {
                      value: 'multi' as WorkspaceMode,
                      label: tr('Multi'),
                    },
                    ]}
                  />
                </div>
                <div className="settings-block workspaces-settings-card">
                  <h2>{tr('Open on create')}</h2>
                  <p className="muted small">{tr('Open a record right after creating it.')}</p>
                  <SettingsChipGroup
                    label={tr('Open on create')}
                    value={draft.openOnCreate}
                    onChange={(openOnCreate) => patch({ openOnCreate })}
                    options={[
                    {
                      value: true,
                      label: tr('On'),
                      title: tr('Navigate to the new record'),
                    },
                    {
                      value: false,
                      label: tr('Off'),
                      title: tr('Stay on the current view'),
                    },
                    ]}
                  />
                </div>
                </>
              ),
            },
            {
              id: 'appearance',
              label: tr('Appearance'),
              content: (
                <>
                <div className="settings-block workspaces-settings-card">
                  <h2>{tr('Theme')}</h2>
                  <div
                    className="settings-chips"
                    role="radiogroup"
                    aria-label={tr('Appearance')}
                  >
                    {(
                      [
                        {
                          value: 'light' as ThemeMode,
                          label: tr('Light'),
                          Icon: IconSun,
                        },
                        {
                          value: 'dark' as ThemeMode,
                          label: tr('Dark'),
                          Icon: IconMoon,
                        },
                      ] as const
                    ).map((opt) => {
                      const on = draft.theme === opt.value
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
                          onClick={() => patch({ theme: opt.value })}
                        >
                          <opt.Icon className="kind-icon" />
                        </button>
                      )
                    })}
                  </div>
                </div>
                <div className="settings-block workspaces-settings-card">
                  <h2>{tr('Language')}</h2>
                  <SettingsChipGroup
                    label={tr('Language')}
                    value={draft.language}
                    onChange={(language) => patch({ language })}
                    options={[
                      { value: 'en', label: 'English' },
                      { value: 'it', label: 'Italiano' },
                    ]}
                  />
                </div>
                <div className="settings-block workspaces-settings-card">
                  <h2>{tr('Spellcheck')}</h2>
                  <SettingsChipGroup
                    label={tr('Spellcheck')}
                    value={draft.spellcheck}
                    onChange={(spellcheck) => patch({ spellcheck })}
                    options={[
                    {
                      value: false,
                      label: tr('Off'),
                      title: tr('Spellcheck off'),
                    },
                    {
                      value: true,
                      label: tr('On'),
                      title: tr('Use the browser dictionary'),
                    },
                    ]}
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
                  <h2>{tr('Taskbar idle flash')}</h2>
                  <p className="muted small">{tr('Flash the taskbar when no timer has been running for a while.')}</p>
                  <SettingsChipGroup
                    label={tr('Taskbar idle flash')}
                    value={draft.idleTaskbarFlash}
                    onChange={(idleTaskbarFlash) => patch({ idleTaskbarFlash })}
                    options={onOff()}
                  />
                  {draft.idleTaskbarFlash ? (
                    <div className="settings-select-field">
                      <label>
                        <span>{tr('Time without a timer')}</span>
                        <select
                          value={draft.idleFlashMinutes}
                          onChange={(e) => patch({ idleFlashMinutes: Number(e.target.value) })}
                        >
                          {IDLE_FLASH_MINUTES.map((m) => (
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
                  <h2>{tr('Office arrival prompt')}</h2>
                  <p className="muted small">{tr('Ask for the arrival time on the first open of a weekday.')}</p>
                  <SettingsChipGroup
                    label={tr('Office arrival prompt')}
                    value={draft.officeArrival}
                    onChange={(officeArrival) => patch({ officeArrival })}
                    options={onOff()}
                  />
                  {draft.officeArrival ? (
                    <DurationFields
                      minutes={draft.officeMinutes}
                      onChange={(officeMinutes) => patch({ officeMinutes })}
                    />
                  ) : null}
                </div>
                <div className="settings-block workspaces-settings-card">
                  <h2>{tr('Help on every page')}</h2>
                  <p className="muted small">{tr('The “?” next to each page title.')}</p>
                  <SettingsChipGroup
                    label={tr('Help on every page')}
                    value={draft.pageHelp}
                    onChange={(pageHelp) => patch({ pageHelp })}
                    options={onOff()}
                  />
                </div>
                <div className="settings-block workspaces-settings-card">
                  <h2>{tr('Open at Windows login')}</h2>
                  <SettingsChipGroup
                    label={tr('Open at Windows login')}
                    value={draft.openAtLogin}
                    onChange={(openAtLogin) => patch({ openAtLogin })}
                    options={onOff()}
                  />
                </div>
                {desktop ? (
                  <div className="settings-block workspaces-settings-card">
                    <h2>{tr('Close window')}</h2>
                    <SettingsChipGroup
                      label={tr('Close window')}
                      value={(draft.closeBehavior ?? '') as CloseBehavior}
                      onChange={(closeBehavior) => patch({ closeBehavior })}
                      options={[
                      {
                        value: 'background' as const,
                        label: tr('Background'),
                        title: tr('Hide to the system tray (open again from the tray)'),
                      },
                      {
                        value: 'quit' as const,
                        label: tr('Quit'),
                        title: tr('Exit the app when the window closes'),
                      },
                      ]}
                    />
                  </div>
                ) : null}
                </>
              ),
            },
            {
              id: 'shortcuts',
              label: tr('Shortcuts'),
              dirty: !sameJson(draft.shortcuts, saved.shortcuts),
              content: (
                <ShortcutSettings
                  value={draft.shortcuts}
                  onChange={(shortcuts) => patch({ shortcuts })}
                />
              ),
            },
            {
              id: 'updates',
              label: tr('App updates'),
              content: (
                <>
                {desktop ? (
                  <div className="settings-block workspaces-settings-card">
                    <h2>{tr('App updates')}</h2>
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
                      value={draft.checkOnStartup}
                      onChange={(checkOnStartup) => patch({ checkOnStartup })}
                      options={onOff()}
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
                        checked={draft.autoLock.onWindowsLock}
                        onChange={(e) =>
                          patch({ autoLock: { ...draft.autoLock, onWindowsLock: e.target.checked } })
                        }
                      />
                      <span>{tr('Lock when Windows locks')}</span>
                    </label>
                    <p className="muted small">{tr('Lock after this long without using the PC:')}</p>
                    <SettingsChipGroup
                      label={tr('Lock after inactivity')}
                      value={String(draft.autoLock.idleMinutes)}
                      onChange={(minutes) =>
                        patch({ autoLock: { ...draft.autoLock, idleMinutes: Number(minutes) } })
                      }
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
                    value={draft.exportAllEncrypt}
                    onChange={(exportAllEncrypt) => patch({ exportAllEncrypt })}
                    options={onOff()}
                  />
                </div>
                </>
              ),
            },
            {
              id: 'data',
              label: tr('Data'),
              content: (
                <>
                <div className="settings-block workspaces-settings-card">
                  <h2>{tr('Data')}</h2>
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
                        if (draft.exportAllEncrypt) setExportPasswordOpen(true)
                        else void runExportAll()
                      }}
                    >
                      {exportBusy
                        ? tr('Exporting…')
                        : tr('Export all vaults…')}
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
        onSave={() =>
          prefs.save((next) => {
            savePrefs(next)
            setSaved(loadPrefs())
          })
        }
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
