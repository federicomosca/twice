import { useState } from 'react'
import { tr } from '../../lib/i18n/tr'
import { Dialog } from './Dialog'

export type PasswordDialogMode =
  | 'unlock'
  | 'enable'
  | 'disable'
  | 'change'
  | 'import'
  | 'exportAll'

type Props = {
  mode: PasswordDialogMode
  /** Optional workspace name in unlock title. */
  workspaceName?: string
  busy?: boolean
  error?: string | null
  /** `current` is filled only when changing the password. */
  onSubmit: (password: string, current: string) => void
  onCancel?: () => void
}

const COPY: Record<
  PasswordDialogMode,
  { title: string; lead: string; confirmLabel: string; needConfirm: boolean }
> = {
  unlock: {
    title: 'Unlock vault',
    lead: 'This vault is encrypted. Enter the password to open it. There is no recovery without the password.',
    confirmLabel: 'Unlock',
    needConfirm: false,
  },
  enable: {
    title: 'Encrypt data',
    lead: 'Choose a password to encrypt this vault at rest (AES-GCM). Only a salt and verifier are stored — never the password. If you forget it, the vault cannot be recovered.',
    confirmLabel: 'Encrypt',
    needConfirm: true,
  },
  disable: {
    title: 'Turn off encryption',
    lead: 'Enter the current password to decrypt the vault and store it as plaintext again.',
    confirmLabel: 'Decrypt',
    needConfirm: false,
  },
  change: {
    title: 'Change password',
    lead: 'The vault is encrypted again with the new password. There is no recovery without it.',
    confirmLabel: 'Change password',
    needConfirm: true,
  },
  import: {
    title: 'Import encrypted vault',
    lead: 'This file is encrypted. Enter the password used when it was exported. Wrong password cannot be recovered.',
    confirmLabel: 'Import',
    needConfirm: false,
  },
  exportAll: {
    title: 'Encrypt all-vaults export',
    lead: 'Choose a password to encrypt plaintext vault dumps in this export (AES-GCM). Vaults already encrypted stay as they are. There is no recovery without the password.',
    confirmLabel: 'Encrypt and export',
    needConfirm: true,
  },
}

function PasswordField({
  label,
  autoFocus,
  value,
  disabled,
  onChange,
}: {
  label: string
  autoFocus?: boolean
  value: string
  disabled: boolean
  onChange: (value: string) => void
}) {
  return (
    <label>
      <span>{label}</span>
      <input
        type="password"
        autoComplete="off"
        spellCheck={false}
        autoFocus={autoFocus}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}

/** Asks for the password to unlock, encrypt, decrypt, import or export. */
export function PasswordDialog({
  mode,
  workspaceName,
  busy = false,
  error = null,
  onSubmit,
  onCancel,
}: Props) {
  const copy = COPY[mode]
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [current, setCurrent] = useState('')
  const changing = mode === 'change'

  const mismatch = copy.needConfirm && confirm.length > 0 && password !== confirm
  const canSubmit =
    password.length > 0 &&
    (!changing || current.length > 0) &&
    (!copy.needConfirm || password === confirm) &&
    !busy

  return (
    <Dialog
      gate={!onCancel}
      className="password-modal"
      title={
        mode === 'unlock' && workspaceName ? tr('Unlock “{0}”', workspaceName) : tr(copy.title)
      }
      onClose={busy ? undefined : onCancel}
      onSubmit={() => {
        if (canSubmit) onSubmit(password, current)
      }}
      actions={
        <>
          {onCancel ? (
            <button type="button" className="ghost" disabled={busy} onClick={onCancel}>
              {tr('Cancel')}
            </button>
          ) : null}
          <button type="submit" disabled={!canSubmit}>
            {busy ? tr('Working…') : tr(copy.confirmLabel)}
          </button>
        </>
      }
    >
      <p className="muted small password-dialog-lead">{tr(copy.lead)}</p>
      {changing ? (
        <PasswordField
          label={tr('Current password')}
          autoFocus
          value={current}
          disabled={busy}
          onChange={setCurrent}
        />
      ) : null}
      <PasswordField
        label={changing ? tr('New password') : tr('Password')}
        autoFocus={!changing}
        value={password}
        disabled={busy}
        onChange={setPassword}
      />
      {copy.needConfirm ? (
        <PasswordField
          label={tr('Confirm password')}
          value={confirm}
          disabled={busy}
          onChange={setConfirm}
        />
      ) : null}
      {mismatch ? (
        <p className="password-dialog-error" role="alert">
          {tr('Passwords do not match')}
        </p>
      ) : null}
      {error ? (
        <p className="password-dialog-error" role="alert">
          {error}
        </p>
      ) : null}
    </Dialog>
  )
}
