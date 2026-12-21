import { useEffect, useState } from 'react'
import {
  disableVaultEncryption,
  enableVaultEncryption,
  isActiveVaultEncrypted,
} from '../db/client'
import { useI18n } from '../hooks/useI18n'
import { PasswordDialog, type PasswordDialogMode } from './PasswordDialog'
import { SettingsChipGroup } from './SettingsChips'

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

  useEffect(() => {
    setEncrypted(isActiveVaultEncrypted())
    setCryptoMsg(null)
    setPasswordMode(null)
    setPasswordError(null)
  }, [workspaceName])

  const onPasswordSubmit = async (password: string) => {
    if (!passwordMode) return
    setCryptoBusy(true)
    setPasswordError(null)
    try {
      if (passwordMode === 'enable') {
        await enableVaultEncryption(password)
        setEncrypted(true)
        setCryptoMsg('Vault encrypted at rest. Exports will be ciphertext.')
        onEncryptionChange?.(true)
      } else if (passwordMode === 'disable') {
        await disableVaultEncryption(password)
        setEncrypted(false)
        setCryptoMsg('Encryption turned off. Vault stored as plaintext.')
        onEncryptionChange?.(false)
      }
      setPasswordMode(null)
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : 'Password action failed',
      )
    } finally {
      setCryptoBusy(false)
    }
  }

  return (
    <>
      {passwordMode === 'enable' || passwordMode === 'disable' ? (
        <PasswordDialog
          mode={passwordMode}
          busy={cryptoBusy}
          error={passwordError}
          onSubmit={(pw) => {
            void onPasswordSubmit(pw)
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
      {cryptoMsg ? <p className="muted small">{cryptoMsg}</p> : null}
    </>
  )
}
