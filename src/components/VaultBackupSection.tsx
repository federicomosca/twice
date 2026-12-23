import { useRef, useState } from 'react'
import {
  applySettingsBackup,
  buildSettingsBackup,
  parseSettingsBackup,
  serializeSettingsBackup,
  settingsBackupFilename,
  summarizeSettingsBackup,
  type SettingsBackup,
} from '../db/settingsBackup'
import { runBackupNow } from '../db/autoBackup'
import { applyLiveCopySettings, copyNow } from '../db/liveCopy'
import {
  isDesktopApp,
  revealInFolder,
  saveExportFile,
} from '../db/desktopStore'
import { downloadJsonFile } from '../db/exportJson'
import {
  clampKeep,
  loadAutoBackupPref,
  saveAutoBackupPref,
  type AutoBackupFrequency,
} from '../lib/autoBackupPref'
import { isInsideFolder, loadDashboardPref } from '../lib/dashboardPref'
import { formatDateTime } from '../lib/formatDate'
import { loadLiveCopyPref, saveLiveCopyPref } from '../lib/liveCopyPref'
import { useI18n } from '../hooks/useI18n'
import { useMissingFolder } from '../hooks/useMissingFolder'
import { ConfirmDialog } from './ConfirmDialog'
import { IconExport, IconImport } from './KindIcons'
import { liveCopyTime, useLiveCopyStatus } from './LiveCopyIndicator'
import { SettingsSectionCard, useSectionDraft } from './settingsSection'
import { tr } from '../lib/i18n/tr'

type SettingsBackupProps = {
  busy?: boolean
  /** Called after settings were restored so the app reloads them. */
  onSettingsRestored: () => void
  onFlash: (message: string, openPath?: string) => void
}

/** Export / restore of the vault settings (navigation, entity config, templates). */
export function VaultSettingsBackupSection({
  busy,
  onSettingsRestored,
  onFlash,
}: SettingsBackupProps) {
  const desktop = isDesktopApp()
  const fileRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<SettingsBackup | null>(null)
  const [error, setError] = useState<string | null>(null)

  const exportSettings = async () => {
    setError(null)
    try {
      const filename = settingsBackupFilename()
      const content = serializeSettingsBackup(buildSettingsBackup())
      if (desktop) {
        const path = await saveExportFile(filename, content)
        onFlash(tr('Exported {0}', filename), path)
      } else {
        downloadJsonFile(filename, content)
        onFlash(tr('Exported {0}', filename))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Export failed'))
    }
  }

  const onPickFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    try {
      setPending(parseSettingsBackup(await file.text()))
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Could not read the file'))
    }
  }

  const confirmImport = () => {
    if (!pending) return
    try {
      applySettingsBackup(pending)
      onSettingsRestored()
      onFlash(tr('Settings restored'))
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Restore failed'))
    }
    setPending(null)
  }

  const summary = pending ? summarizeSettingsBackup(pending) : null

  return (
    <SettingsSectionCard
      title={tr('Vault settings backup')}
      showActions={false}
    >
      <div className="workspaces-io-actions">
        <button
          type="button"
          className="ghost"
          disabled={busy}
          onClick={() => void exportSettings()}
        >
          <IconExport className="kind-icon" />{tr('Export settings')}</button>
        <button
          type="button"
          className="ghost"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
        >
          <IconImport className="kind-icon" />{tr('Import settings')}</button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            void onPickFile(file)
          }}
        />
      </div>
      {error ? (
        <p className="vault-backup-error" role="alert">
          {error}
        </p>
      ) : null}
      {pending && summary ? (
        <ConfirmDialog
          title={tr('Restore settings?')}
          message={tr('This replaces the vault settings (navigation, stages, types, statuses, artifacts, priorities) with the file from {0}, and merges {1} project type(s) and {2} template(s). Built-in ones are kept.', pending.exported_at
              ? formatDateTime(pending.exported_at)
              : tr('an unknown date'), summary.typeDefs, summary.templates)}
          confirmLabel={tr('Restore')}
          danger={false}
          onCancel={() => setPending(null)}
          onConfirm={confirmImport}
        />
      ) : null}
    </SettingsSectionCard>
  )
}

type AutoDraft = {
  enabled: boolean
  /** Live backup; it shares the folder with the automatic backup. */
  live: boolean
  frequency: AutoBackupFrequency
  folder: string
  /** Kept as text while typing; clamped on save. */
  keep: string
}

function savedAutoDraft(): AutoDraft {
  const pref = loadAutoBackupPref()
  return {
    enabled: pref.enabled,
    live: loadLiveCopyPref().enabled,
    frequency: pref.frequency,
    folder: pref.folder,
    keep: String(pref.keep),
  }
}

/** Draft of the automatic backup settings; the page's Save / Cancel drives it. */
export function useAutoBackupDraft() {
  const [saved, setSaved] = useState<AutoDraft>(() => savedAutoDraft())
  const draft = useSectionDraft(saved)
  const [info, setInfo] = useState(() => loadAutoBackupPref())
  const save = () =>
    draft.save((d) => {
      const next = saveAutoBackupPref({
        enabled: d.enabled,
        frequency: d.frequency,
        folder: d.folder.trim(),
        keep: clampKeep(d.keep),
      })
      saveLiveCopyPref({ enabled: d.live })
      void applyLiveCopySettings()
      setSaved(savedAutoDraft())
      setInfo(next)
    })
  const folderCheck = useMissingFolder()

  /** True when the page can be saved now. */
  const checkFolder = async (): Promise<boolean> => {
    folderCheck.clearError()
    const d = draft.draft
    const folder = d.folder.trim()
    if (!draft.dirty || !isDesktopApp() || !(d.enabled || d.live) || !folder) {
      return true
    }
    return folderCheck.check(folder)
  }

  return {
    draft,
    info,
    setInfo,
    save,
    dirty: draft.dirty,
    cancel: () => {
      folderCheck.clearError()
      draft.cancel()
    },
    checkFolder,
    createMissing: folderCheck.create,
    missing: folderCheck.missing,
    dismissMissing: folderCheck.dismiss,
    folderError: folderCheck.error,
  }
}

/** Automatic vault backup (desktop only). */
export function AutoBackupSection({
  busy,
  onFlash,
  controller,
}: {
  busy?: boolean
  onFlash: (message: string, openPath?: string) => void
  controller: ReturnType<typeof useAutoBackupDraft>
}) {
  const { t } = useI18n()
  const desktop = isDesktopApp()
  const { draft, info, setInfo } = controller
  const live = useLiveCopyStatus()
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const backupNow = async () => {
    setRunning(true)
    setError(null)
    try {
      const path = await runBackupNow()
      if (path) onFlash(tr('Backup saved'), path)
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Backup failed'))
    } finally {
      setInfo(loadAutoBackupPref())
      setRunning(false)
    }
  }

  if (!desktop) {
    return (
      <SettingsSectionCard
        title={tr('Automatic backup')}
        hint={tr('Available in the desktop app only: the browser version cannot write backup files to a folder.')}
        showActions={false}
      >
        {null}
      </SettingsSectionCard>
    )
  }

  const d = draft.draft
  const dashboard = loadDashboardPref()
  const inSharedFolder =
    (d.enabled || d.live) &&
    dashboard.enabled &&
    isInsideFolder(d.folder, dashboard.folder)
  return (
    <SettingsSectionCard
      title={tr('Automatic backup')}
      showActions={false}
    >
      <div className="vault-backup">
        <label className="vault-backup-row">
          <input
            type="checkbox"
            checked={d.enabled}
            onChange={(e) =>
              draft.setDraft({ ...d, enabled: e.target.checked })
            }
          />
          <span>{tr('Back up automatically')}</span>
        </label>
        <label className="vault-backup-row">
          <input
            type="checkbox"
            checked={d.live}
            onChange={(e) => draft.setDraft({ ...d, live: e.target.checked })}
          />
          <span>{tr('Keep a live backup')}</span>
        </label>
        <p className="muted small">{tr('The live backup is one file, updated about 30 seconds after a change (up to 5 minutes for large vaults). Choose a folder synced by your drive to have it outside this PC. It follows every change, deletions included: dated backups are what lets you go back.')}</p>
        <div className="vault-backup-fields">
          <label>
            <span className="muted small">{tr('Frequency')}</span>
            <select
              value={d.frequency}
              disabled={!d.enabled}
              onChange={(e) =>
                draft.setDraft({
                  ...d,
                  frequency: e.target.value as AutoBackupFrequency,
                })
              }
            >
              <option value="daily">{tr('Every day')}</option>
              <option value="weekly">{tr('Every week')}</option>
            </select>
          </label>
          <label>
            <span className="muted small">{tr('Copies to keep')}</span>
            <input
              type="number"
              min={1}
              max={99}
              value={d.keep}
              disabled={!d.enabled}
              onChange={(e) => draft.setDraft({ ...d, keep: e.target.value })}
            />
          </label>
          <label className="vault-backup-folder">
            <span className="muted small">
              {d.live
                ? tr('Folder (required for the live backup)')
                : tr('Folder (empty = app data / backups)')}
            </span>
            <input
              type="text"
              value={d.folder}
              disabled={!d.enabled && !d.live}
              placeholder={tr('C:\\Backups\\twice')}
              onChange={(e) => draft.setDraft({ ...d, folder: e.target.value })}
            />
          </label>
        </div>
        {controller.folderError ? (
          <p className="vault-backup-error" role="alert">
            {controller.folderError}
          </p>
        ) : null}
        {inSharedFolder ? (
          <p className="vault-backup-error" role="alert">{tr('Colleagues can open this folder: it holds the team dashboard. A backup here would give them the whole vault.')}</p>
        ) : null}
        <div className="workspaces-io-actions">
          <button
            type="button"
            className="ghost"
            disabled={busy || running || draft.dirty}
            title={
              draft.dirty ? t('common.save') + tr(' first') : tr('Back up this vault now')
            }
            onClick={() => void backupNow()}
          >
            {running ? tr('Backing up…') : tr('Back up now')}
          </button>
          {live.enabled ? (
            <button
              type="button"
              className="ghost"
              disabled={busy || draft.dirty}
              onClick={() => void copyNow()}
            >{tr('Update live backup now')}</button>
          ) : null}
          {live.enabled && live.lastPath ? (
            <button
              type="button"
              className="ghost"
              onClick={() => {
                revealInFolder(live.lastPath!).catch((err) =>
                  onFlash(err instanceof Error ? err.message : String(err)),
                )
              }}
            >{tr('Show live backup')}</button>
          ) : null}
        </div>
        <p className="muted small">
          {info.lastRunAt
            ? tr('Last backup: {0}', formatDateTime(info.lastRunAt))
            : tr('No backup yet.')}
        </p>
        {info.lastError ? (
          <p className="vault-backup-error" role="alert">{tr('Last attempt failed: ')}{info.lastError}
          </p>
        ) : null}
        {live.enabled ? (
          <p className="muted small">
            {live.lastCopyAt
              ? tr('Last live backup: {0}.', liveCopyTime(live.lastCopyAt))
              : tr('No live backup yet.')}{' '}{tr('To restore it, use Data → Import and choose that file.')}</p>
        ) : null}
        {live.enabled && live.lastError ? (
          <p className="vault-backup-error" role="alert">{tr('Live backup failed: ')}{live.lastError}
          </p>
        ) : null}
        {error ? (
          <p className="vault-backup-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </SettingsSectionCard>
  )
}
