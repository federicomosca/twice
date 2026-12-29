import { applyLiveCopySettings } from '../../vault/liveCopy'
import { autoBackupPref, clampKeep, type AutoBackup } from '../../lib/autoBackupPref'
import { liveCopyPref } from '../../lib/liveCopyPref'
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
