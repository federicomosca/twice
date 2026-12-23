import { useEffect, useState } from 'react'
import { activeVaultBackups, runBackupNow } from '../db/autoBackup'
import {
  changeVaultPassword,
  disableVaultEncryption,
  enableVaultEncryption,
  isActiveVaultEncrypted,
} from '../db/client'
import { isDesktopApp } from '../db/desktopStore'
import { copyNow } from '../db/liveCopy'
import { useI18n } from '../hooks/useI18n'
import { ConfirmDialog } from './ConfirmDialog'
import { notifySecurityChanged } from '../lib/autoLockPref'
import { PasswordDialog, type PasswordDialogMode } from './PasswordDialog'
import { SettingsChipGroup } from './SettingsChips'
import { tr } from '../lib/i18n/tr'

type Props = {
  workspaceName: string
  busy?: boolean
  onEncryptionChange?: (encrypted: boolean) => void
}

/**
 * Per-vault Encrypt data (PBKDF2 + AES-GCM). Used from Vault settings
 * and the Vaults page.
 */
export function VaultEncryptSection({
  workspaceName,
  busy = false,
  onEncryptionChange,
}: Props) {
  const { t } = useI18n()
  const [encrypted, setEncrypted] = useState(() => isActiveVaultEncrypted())
  const [cryptoBusy, setCryptoBusy] = useState(false)
  const [passwordMode, setPasswordMode] = useState<PasswordDialogMode | null>(
    null,
  )
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [cryptoMsg, setCryptoMsg] = useState<string | null>(null)

  /** Old backups still readable without the new password. */
  const [stale, setStale] = useState<{ count: number; encrypted: boolean } | null>(
    null,
  )

  const askAboutBackups = async (encryptedCopies: boolean) => {
    if (!isDesktopApp()) return
    try {
      const count = (await activeVaultBackups(encryptedCopies)).length
      if (count > 0) setStale({ count, encrypted: encryptedCopies })
    } catch (err) {
      setCryptoMsg(tr('Could not check the old backups: {0}', String(err)))
    }
  }

  // The old files go only after a new backup is on disk.
  const replaceBackups = async (encryptedCopies: boolean) => {
    setStale(null)
    setCryptoBusy(true)
    try {
      const path = await runBackupNow()
      if (!path) throw new Error(tr('a backup is already running'))
      const removed = await activeVaultBackups(encryptedCopies, {
        keepPath: path,
        remove: true,
      })
      setCryptoMsg(tr('New backup saved, {0} old one(s) deleted.', removed.length))
    } catch (err) {
      setCryptoMsg(
        tr('Old backups not deleted: {0}', err instanceof Error ? err.message : String(err)),
      )
    } finally {
      setCryptoBusy(false)
    }
  }

  useEffect(() => {
    setStale(null)
    setEncrypted(isActiveVaultEncrypted())
    setCryptoMsg(null)
    setPasswordMode(null)
    setPasswordError(null)
  }, [workspaceName])

  const onPasswordSubmit = async (password: string, current: string) => {
    if (!passwordMode) return
    setCryptoBusy(true)
    setPasswordError(null)
    try {
      if (passwordMode === 'enable') {
        await enableVaultEncryption(password)
        setEncrypted(true)
        setCryptoMsg(tr('Vault encrypted at rest. Exports will be ciphertext.'))
        onEncryptionChange?.(true)
        await askAboutBackups(false)
      } else if (passwordMode === 'change') {
        await changeVaultPassword(current, password)
        setCryptoMsg(tr('Password changed.'))
        void copyNow()
        await askAboutBackups(true)
      } else if (passwordMode === 'disable') {
        await disableVaultEncryption(password)
        setEncrypted(false)
        setCryptoMsg(tr('Encryption turned off. Vault stored as plaintext.'))
        onEncryptionChange?.(false)
      }
      setPasswordMode(null)
      notifySecurityChanged()
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : tr('Password action failed'),
      )
    } finally {
      setCryptoBusy(false)
    }
  }

  return (
    <>
      {stale ? (
        <ConfirmDialog
          title={
            stale.encrypted
              ? tr('Backups with the old password')
              : tr('Unencrypted backups')
          }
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
      {passwordMode ? (
        <PasswordDialog
          mode={passwordMode}
          busy={cryptoBusy}
          error={passwordError}
          onSubmit={(pw, current) => {
            void onPasswordSubmit(pw, current)
          }}
          onCancel={() => {
            if (cryptoBusy) return
            setPasswordMode(null)
            setPasswordError(null)
          }}
        />
      ) : null}

      <h3 className="workspaces-settings-sub" id="vault-encrypt-title">
        {t('settings.encrypt')}
      </h3>
      <SettingsChipGroup
        label={t('settings.encrypt')}
        value={encrypted}
        disabled={cryptoBusy || busy}
        onChange={(on) => {
          setPasswordError(null)
          if (on) setPasswordMode('enable')
          else setPasswordMode('disable')
        }}
        options={
          [
            { value: true, label: t('common.on') },
            { value: false, label: t('common.off') },
          ] as const
        }
      />
      {encrypted ? (
        <button
          type="button"
          className="ghost"
          disabled={cryptoBusy || busy}
          onClick={() => {
            setPasswordError(null)
            setPasswordMode('change')
          }}
        >{tr('Change password')}</button>
      ) : null}
      {cryptoMsg ? <p className="muted small">{cryptoMsg}</p> : null}
    </>
  )
}
