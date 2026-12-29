import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { runBackupNow } from '../../db/autoBackup'
import { revealInFolder } from '../../db/desktopStore'
import { applyLiveCopySettings, copyNow } from '../../db/liveCopy'
import { useMissingFolder } from '../../hooks/useMissingFolder'
import { autoBackupPref, clampKeep, type AutoBackup } from '../../lib/autoBackupPref'
import { dashboardPref, isInsideFolder } from '../../lib/dashboardPref'
import { isDesktopApp } from '../../lib/desktop'
import { errorDetail } from '../../lib/errors'
import { formatDateTime } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { liveCopyPref } from '../../lib/liveCopyPref'
import { liveCopyTime, useLiveCopyStatus } from '../sidebar/LiveCopyIndicator'
import { SettingsSectionCard, useSectionDraft } from './settingsSection'

type AutoDraft = {
  enabled: boolean
  /** Live backup; it shares the folder with the automatic backup. */
  live: boolean
  frequency: AutoBackup['frequency']
  folder: string
  /** Kept as text while typing; clamped on save. */
  keep: string
}

function savedAutoDraft(): AutoDraft {
  const pref = autoBackupPref.load()
  return {
    enabled: pref.enabled,
    live: liveCopyPref.load().enabled,
    frequency: pref.frequency,
    folder: pref.folder,
    keep: String(pref.keep),
  }
}

/** Draft of the automatic backup settings; the page's Save / Cancel drives it. */
export function useAutoBackupDraft() {
  const [saved, setSaved] = useState(savedAutoDraft)
  const draft = useSectionDraft(saved)
  const [info, setInfo] = useState(autoBackupPref.load)
  const save = () =>
    draft.save((d) => {
      const next = autoBackupPref.save({
        enabled: d.enabled,
        frequency: d.frequency,
        folder: d.folder.trim(),
        keep: clampKeep(Number(d.keep)),
      })
      liveCopyPref.save({ enabled: d.live })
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
  controller,
}: {
  controller: ReturnType<typeof useAutoBackupDraft>
}) {
  const {
    flash,
    vault: { busy },
  } = useApp()
  const { draft, info, setInfo } = controller
  const live = useLiveCopyStatus()
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const backupNow = async () => {
    setRunning(true)
    setError(null)
    try {
      const path = await runBackupNow()
      if (path) flash(tr('Backup saved'), path)
    } catch (err) {
      setError(errorDetail(err))
    } finally {
      setInfo(autoBackupPref.load())
      setRunning(false)
    }
  }

  if (!isDesktopApp()) {
    return (
      <SettingsSectionCard
        title={tr('Automatic backup')}
        hint={tr('Available in the desktop app only: the browser version cannot write backup files to a folder.')}
       />
    )
  }

  const d = draft.draft
  const dashboard = dashboardPref.load()
  const inSharedFolder =
    (d.enabled || d.live) &&
    dashboard.enabled &&
    isInsideFolder(d.folder, dashboard.folder)
  return (
    <SettingsSectionCard title={tr('Automatic backup')}>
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
                  frequency: e.target.value as AutoBackup['frequency'],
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
              draft.dirty ? tr('Save') + tr(' first') : tr('Back up this vault now')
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
                  flash(errorDetail(err)),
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
