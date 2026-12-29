import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import {
  buildSettingsBackup,
  parseSettingsBackup,
  settingsBackupFilename,
  type SettingsBackup,
} from '../../db/settingsBackup'
import { updateWorkspaceEntityConfig } from '../../db/vaultConfig'
import { errorDetail } from '../../lib/errors'
import { formatDateTime } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { pickFiles } from '../../lib/pickFiles'
import { saveFile } from '../../lib/saveFile'
import { ConfirmDialog } from '../dialogs/ConfirmDialog'
import { IconExport, IconImport } from '../common/KindIcons'
import { SettingsSectionCard } from './settingsSection'

/** The settings of the vault, without its data, to a file and back. */
export function SettingsFileSection() {
  const { refresh, flash, vault } = useApp()
  /** Read from a file, waiting for a yes. */
  const [pending, setPending] = useState<SettingsBackup | null>(null)
  const [error, setError] = useState<string | null>(null)

  const attempt = async (action: () => void | Promise<void>) => {
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(errorDetail(err))
    }
  }
  const exportSettings = () =>
    attempt(async () => {
      const filename = settingsBackupFilename()
      flash(tr('Exported {0}', filename), await saveFile(filename, buildSettingsBackup()))
    })
  const chooseFile = () =>
    pickFiles(
      ([file]) =>
        void attempt(async () => setPending(parseSettingsBackup(await file.text()))),
      { accept: '.json,application/json' },
    )
  const restore = ({ config }: SettingsBackup) => {
    setPending(null)
    void attempt(() => {
      updateWorkspaceEntityConfig(config)
      refresh()
      flash(tr('Settings restored'))
    })
  }

  return (
    <SettingsSectionCard title={tr('Vault settings backup')}>
      <div className="workspaces-io-actions">
        <button
          type="button"
          className="ghost"
          disabled={vault.busy}
          onClick={() => void exportSettings()}
        >
          <IconExport className="kind-icon" />{tr('Export settings')}</button>
        <button type="button" className="ghost" disabled={vault.busy} onClick={chooseFile}>
          <IconImport className="kind-icon" />{tr('Import settings')}</button>
      </div>
      {error ? (
        <p className="vault-backup-error" role="alert">
          {error}
        </p>
      ) : null}
      {pending ? (
        <ConfirmDialog
          title={tr('Restore settings?')}
          message={tr(
            'This replaces the vault settings (stages, types, statuses, artifacts, priorities) with those in the file from {0}.',
            pending.exportedAt ? formatDateTime(pending.exportedAt) : tr('an unknown date'),
          )}
          confirmLabel={tr('Restore')}
          danger={false}
          onCancel={() => setPending(null)}
          onConfirm={() => restore(pending)}
        />
      ) : null}
    </SettingsSectionCard>
  )
}
