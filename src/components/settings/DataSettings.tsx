import { useEffect, useState } from 'react'
import { getDesktopDataDir } from '../../db/desktopStore'
import { exportAllVaults } from '../../db/exportAllVaults'
import { getCrashLogPath } from '../../lib/crashLog'
import { isDesktopApp } from '../../lib/desktop'
import { errorDetail } from '../../lib/errors'
import { tr } from '../../lib/i18n/tr'
import { getActiveWorkspace, workspaceFolderName } from '../../lib/workspaces'
import { PasswordDialog } from '../dialogs/PasswordDialog'
import { SettingBlock } from './SettingBlock'

/** Where the data is, and the export of every vault, with a password if `encrypt`. */
export function DataSettings({ encrypt }: { encrypt: boolean }) {
  const [dataDir, setDataDir] = useState<string | null>(null)
  const [logPath, setLogPath] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [askingPassword, setAskingPassword] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!isDesktopApp()) return
    void getDesktopDataDir().then(setDataDir)
    void getCrashLogPath().then(setLogPath)
  }, [])

  const exportAll = async (password?: string) => {
    setAskingPassword(false)
    setBusy(true)
    setMessage(null)
    try {
      const { saved, unreadable } = await exportAllVaults(password)
      const result = saved
        ? tr('Exported {0} vault dump(s).', saved)
        : tr('No vault dumps found to export.')
      const missing = tr('Not exported, could not be read: {0}.', unreadable.join(', '))
      setMessage(unreadable.length ? `${result} ${missing}` : result)
    } catch (err) {
      setMessage(errorDetail(err))
    } finally {
      setBusy(false)
    }
  }

  const { id, name } = getActiveWorkspace()
  return (
    <SettingBlock title={tr('Data')}>
      {dataDir ? (
        <p className="muted small">{tr('Data folder: ')}<code>{dataDir}</code>
          <br />{tr('Active vault: ')}<code>{name}</code>
          <br />{tr('Database file:')}{' '}
          <code>{tr('workspaces\\')}{workspaceFolderName(id)}{tr('\\twice.sqlite.v5.b64')}</code>
          <br />{tr('Crash log:')}{' '}
          <code>{logPath ?? tr('{0}\\twice.log', dataDir)}</code>
        </p>
      ) : null}
      <div className="settings-data-actions">
        <button
          type="button"
          disabled={busy}
          onClick={() => (encrypt ? setAskingPassword(true) : void exportAll())}
        >
          {busy ? tr('Exporting…') : tr('Export all vaults…')}
        </button>
      </div>
      {message ? <p className="muted small">{message}</p> : null}
      {askingPassword ? (
        <PasswordDialog
          mode="exportAll"
          onSubmit={(password) => void exportAll(password)}
          onCancel={() => setAskingPassword(false)}
        />
      ) : null}
    </SettingBlock>
  )
}
