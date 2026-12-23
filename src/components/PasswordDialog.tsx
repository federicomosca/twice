import { useEffect, useRef, useState } from 'react'
import { tr } from '../lib/i18n/tr'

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

/** Password prompt for encrypt / unlock / import / disable. */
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
  const needCurrent = mode === 'change'
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!onCancel) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onCancel])

  const mismatch =
    copy.needConfirm && confirm.length > 0 && password !== confirm
  const canSubmit =
    password.length > 0 &&
    (!needCurrent || current.length > 0) &&
    (!copy.needConfirm || password === confirm) &&
    !busy

  const submit = () => {
    if (!canSubmit) return
    onSubmit(password, current)
  }

  const title =
    mode === 'unlock' && workspaceName
      ? tr('Unlock “{0}”', workspaceName)
      : tr(copy.title)

  const unlockGate = mode === 'unlock' && !onCancel

  return (
    <div
      className={unlockGate ? 'unlock-boot' : 'modal-backdrop'}
      role="presentation"
      onClick={onCancel && !busy ? onCancel : undefined}
    >
      <form
        className="modal password-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="password-dialog-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {unlockGate ? <div className="boot-brand">{tr('TWICE')}</div> : null}
        <h2 id="password-dialog-title">{title}</h2>
        <p className="muted small password-dialog-lead">{tr(copy.lead)}</p>
        {needCurrent ? (
          <label>
            <span>{tr('Current password')}</span>
            <input
              ref={inputRef}
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={current}
              disabled={busy}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </label>
        ) : null}
        <label>
          <span>{needCurrent ? tr('New password') : tr('Password')}</span>
          <input
            ref={needCurrent ? undefined : inputRef}
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={password}
            disabled={busy}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {copy.needConfirm ? (
          <label>
            <span>{tr('Confirm password')}</span>
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={confirm}
              disabled={busy}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </label>
        ) : null}
        {mismatch ? (
          <p className="password-dialog-error" role="alert">{tr('Passwords do not match')}</p>
        ) : null}
        {error ? (
          <p className="password-dialog-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="modal-actions">
          {onCancel ? (
            <button
              type="button"
              className="ghost"
              disabled={busy}
              onClick={onCancel}
            >{tr('Cancel')}</button>
          ) : null}
          <button type="submit" disabled={!canSubmit}>
            {busy ? tr('Working…') : tr(copy.confirmLabel)}
          </button>
        </div>
      </form>
    </div>
  )
}
