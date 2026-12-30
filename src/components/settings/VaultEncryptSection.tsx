import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { activeVaultBackups, runBackupNow } from '../../vault/autoBackup'
import { changeVaultPassword, disableVaultEncryption, enableVaultEncryption, isVaultEncrypted } from '../../vault/password'
import { copyNow } from '../../vault/liveCopy'
import { isDesktopApp } from '../../lib/desktop'
import { errorDetail } from '../../lib/errors'
import { tr } from '../../lib/i18n/tr'
import { ConfirmDialog } from '../dialogs/ConfirmDialog'
import { PasswordDialog } from '../dialogs/PasswordDialog'
import { ChoiceBlock } from './SettingBlock'

/** Encrypts the open vault with a password, changes it or takes it away. */
export function VaultEncryptSection() {
  const { vault, refresh } = useApp()
  const encrypted = isVaultEncrypted()
  const [working, setWorking] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  /** What the password being asked is for. */
  const [asking, setAsking] = useState<'enable' | 'disable' | 'change' | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Old backups that open without the new password. */
  const [stale, setStale] = useState<{ count: number; encrypted: boolean } | null>(null)

  const ask = (mode: typeof asking) => {
    setError(null)
    setAsking(mode)
  }

  const lookForOldBackups = async (withPassword: boolean) => {
    if (!isDesktopApp()) return
    try {
      const count = (await activeVaultBackups({ encrypted: withPassword })).length
      if (count > 0) setStale({ count, encrypted: withPassword })
    } catch (err) {
      setMessage(tr('Could not check the old backups: {0}', String(err)))
    }
  }

  // The old files go only after a new backup is on disk.
  const replaceBackups = async (withPassword: boolean) => {
    setStale(null)
    setWorking(true)
    try {
      const path = await runBackupNow()
      if (!path) throw new Error(tr('a backup is already running'))
      const removed = await activeVaultBackups({ encrypted: withPassword, keepPath: path, remove: true })
      setMessage(tr('New backup saved, {0} old one(s) deleted.', removed.length))
    } catch (err) {
      setMessage(tr('Old backups not deleted: {0}', errorDetail(err)))
    } finally {
      setWorking(false)
    }
  }

  const apply = async (password: string, current: string) => {
    setWorking(true)
    setError(null)
    try {
      if (asking === 'enable') {
        await enableVaultEncryption(password)
        setMessage(tr('Vault encrypted at rest. Exports will be ciphertext.'))
        refresh()
        void copyNow()
        await lookForOldBackups(false)
      } else if (asking === 'change') {
        await changeVaultPassword(current, password)
        setMessage(tr('Password changed.'))
        void copyNow()
        await lookForOldBackups(true)
      } else {
        await disableVaultEncryption(password)
        setMessage(tr('Encryption turned off. Vault stored as plaintext.'))
        refresh()
      }
      setAsking(null)
    } catch (err) {
      setError(errorDetail(err))
    } finally {
      setWorking(false)
    }
  }

  const busy = working || vault.busy
  return (
    <ChoiceBlock
      title={tr('Encrypt data')}
      value={encrypted}
      disabled={busy}
      onChange={(on) => ask(on ? 'enable' : 'disable')}
    >
      {encrypted ? (
        <button type="button" className="ghost" disabled={busy} onClick={() => ask('change')}>
          {tr('Change password')}
        </button>
      ) : null}
      {message ? <p className="muted small">{message}</p> : null}

      {asking ? (
        <PasswordDialog
          mode={asking}
          busy={working}
          error={error}
          onSubmit={(password, current) => void apply(password, current)}
          onCancel={() => ask(null)}
        />
      ) : null}
      {stale ? (
        <ConfirmDialog
          title={stale.encrypted ? tr('Backups with the old password') : tr('Unencrypted backups')}
          message={
            stale.encrypted
              ? tr('{0} backup(s) still open with the old password. Delete them and make a new backup, or keep them and remember that password.', stale.count)
              : tr('{0} backup(s) of this vault can be read without a password. Delete them and make a new encrypted backup?', stale.count)
          }
          confirmLabel={tr('Delete and back up')}
          cancelLabel={tr('Keep them')}
          onCancel={() => setStale(null)}
          onConfirm={() => void replaceBackups(stale.encrypted)}
        />
      ) : null}
    </ChoiceBlock>
  )
}
