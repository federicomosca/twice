import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { runBackupNow } from '../../vault/autoBackup'
import { revealInFolder } from '../../vault/desktopStore'
import { applyLiveCopySettings, copyNow } from '../../vault/liveCopy'
import { autoBackupPref, clampKeep, type AutoBackup } from '../../lib/autoBackupPref'
import { dashboardPref, isInsideFolder } from '../../lib/dashboardPref'
import { isDesktopApp } from '../../lib/desktop'
import { errorDetail } from '../../lib/errors'
import { formatDateTime } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { liveCopyPref } from '../../lib/liveCopyPref'
import { ErrorText } from '../common/ErrorText'
import { liveCopyTime, useLiveCopyStatus } from '../sidebar/LiveCopyIndicator'
import { SettingBlock } from './SettingBlock'
import { useFolderDraft } from './useDraft'

type Backup = Pick<AutoBackup, 'enabled' | 'frequency' | 'folder'> & {
  /** Live backup; it shares the folder with the automatic backup. */
  live: boolean
  /** Kept as text while typing; clamped on save. */
  keep: string
}

function load(): Backup {
  const { enabled, frequency, folder, keep } = autoBackupPref.load()
  return { enabled, frequency, folder, keep: String(keep), live: liveCopyPref.load().enabled }
}

function persist({ live, keep, ...backup }: Backup): void {
  autoBackupPref.save({ ...backup, keep: clampKeep(Number(keep)) })
  liveCopyPref.save({ enabled: live })
  void applyLiveCopySettings()
}

/** Draft of the automatic backup; the page's Save / Cancel drives it. */
export const useBackupDraft = () => useFolderDraft(load, persist, (backup) => backup.enabled || backup.live)

/** Automatic vault backup (desktop only). */
export function AutoBackupSection({ backup }: { backup: ReturnType<typeof useBackupDraft> }) {
  const {
    flash,
    vault: { busy },
  } = useApp()
  const { draft, dirty, patch } = backup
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
      setRunning(false)
    }
  }

  if (!isDesktopApp()) {
    return (
      <SettingBlock
        title={tr('Automatic backup')}
        hint={tr('Available in the desktop app only: the browser version cannot write backup files to a folder.')}
      />
    )
  }

  const last = autoBackupPref.load()
  const dashboard = dashboardPref.load()
  const inSharedFolder =
    (draft.enabled || draft.live) &&
    dashboard.enabled &&
    isInsideFolder(draft.folder, dashboard.folder)
  return (
    <SettingBlock title={tr('Automatic backup')}>
      <div className="vault-backup">
        <label className="vault-backup-row">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(e) => patch({ enabled: e.target.checked })}
          />
          <span>{tr('Back up automatically')}</span>
        </label>
        <label className="vault-backup-row">
          <input
            type="checkbox"
            checked={draft.live}
            onChange={(e) => patch({ live: e.target.checked })}
          />
          <span>{tr('Keep a live backup')}</span>
        </label>
        <p className="muted small">{tr('The live backup is one file, updated about 30 seconds after a change (up to 5 minutes for large vaults). Choose a folder synced by your drive to have it outside this PC. It follows every change, deletions included: dated backups are what lets you go back.')}</p>
        <div className="vault-backup-fields">
          <label>
            <span className="muted small">{tr('Frequency')}</span>
            <select
              value={draft.frequency}
              disabled={!draft.enabled}
              onChange={(e) => patch({ frequency: e.target.value as AutoBackup['frequency'] })}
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
              value={draft.keep}
              disabled={!draft.enabled}
              onChange={(e) => patch({ keep: e.target.value })}
            />
          </label>
          <label className="vault-backup-folder">
            <span className="muted small">
              {draft.live
                ? tr('Folder (required for the live backup)')
                : tr('Folder (empty = app data / backups)')}
            </span>
            <input
              type="text"
              value={draft.folder}
              disabled={!draft.enabled && !draft.live}
              placeholder={tr('C:\\Backups\\twice')}
              onChange={(e) => patch({ folder: e.target.value })}
            />
          </label>
        </div>
        <ErrorText>{backup.folder.error}</ErrorText>
        <ErrorText>
          {inSharedFolder
            ? tr('Colleagues can open this folder: it holds the team dashboard. A backup here would give them the whole vault.')
            : null}
        </ErrorText>
        <div className="vaults-io-actions">
          <button
            type="button"
            className="ghost"
            disabled={busy || running || dirty}
            title={dirty ? tr('Save first') : tr('Back up this vault now')}
            onClick={() => void backupNow()}
          >
            {running ? tr('Backing up…') : tr('Back up now')}
          </button>
          {live.enabled ? (
            <button
              type="button"
              className="ghost"
              disabled={busy || dirty}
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
          {last.lastRunAt
            ? tr('Last backup: {0}', formatDateTime(last.lastRunAt))
            : tr('No backup yet.')}
        </p>
        <ErrorText>{last.lastError ? tr('Last attempt failed: ') + last.lastError : null}</ErrorText>
        {live.enabled ? (
          <p className="muted small">
            {live.lastCopyAt
              ? tr('Last live backup: {0}.', liveCopyTime(live.lastCopyAt))
              : tr('No live backup yet.')}{' '}{tr('To restore it, use Data → Import and choose that file.')}</p>
        ) : null}
        <ErrorText>
          {live.enabled && live.lastError ? tr('Live backup failed: ') + live.lastError : null}
        </ErrorText>
        <ErrorText>{error}</ErrorText>
      </div>
    </SettingBlock>
  )
}
