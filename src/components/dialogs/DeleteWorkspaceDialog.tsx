import { useState } from 'react'
import { tr } from '../../lib/i18n/tr'
import { Dialog } from './Dialog'

type Props = {
  workspaceName: string
  encrypted: boolean
  busy?: boolean
  error?: string | null
  onConfirm: (password: string | null) => void
  onCancel: () => void
}

/**
 * Destructive delete gate: always type the workspace name;
 * encrypted vaults also require the encryption password (no recovery without it).
 */
export function DeleteWorkspaceDialog({
  workspaceName,
  encrypted,
  busy = false,
  error = null,
  onConfirm,
  onCancel,
}: Props) {
  const [typedName, setTypedName] = useState('')
  const [password, setPassword] = useState('')

  // Modal label CSS uppercases the name; accept typed input case-insensitively.
  const nameMatches =
    typedName.toLowerCase() === workspaceName.toLowerCase()
  const passwordOk = !encrypted || password.length > 0
  const canSubmit = nameMatches && passwordOk && !busy

  const submit = () => {
    if (!canSubmit) return
    onConfirm(encrypted ? password : null)
  }

  return (
    <Dialog
      alert
      title={tr('Delete vault “{0}”?', workspaceName)}
      message={
        encrypted
          ? tr('This permanently removes this encrypted local vault and all data in it. Enter the vault name and encryption password to confirm. There is no recovery without the password.')
          : tr('This permanently removes this local vault and all data in it. Type the vault name to confirm. This cannot be undone.')
      }
      className="password-modal"
      onClose={busy ? undefined : onCancel}
      onSubmit={submit}
      actions={
        <>
          <button
            type="button"
            className="ghost"
            disabled={busy}
            onClick={onCancel}
          >{tr('Cancel')}</button>
          <button type="submit" className="danger" disabled={!canSubmit}>
            {busy ? tr('Deleting…') : tr('Delete')}
          </button>
        </>
      }
    >
      <label>
        <span>{tr('Type “{0}” to confirm', workspaceName)}</span>
        <input
          autoFocus
          type="text"
          autoComplete="off"
          spellCheck={false}
          value={typedName}
          disabled={busy}
          onChange={(e) => setTypedName(e.target.value)}
        />
      </label>
      {encrypted ? (
        <label>
          <span>{tr('Encryption password')}</span>
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={password}
            disabled={busy}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
      ) : null}
      {error ? (
        <p className="password-dialog-error" role="alert">
          {error}
        </p>
      ) : null}
    </Dialog>
  )
}
