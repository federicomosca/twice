import { useState } from 'react'
import { tr } from '../../lib/i18n/tr'
import { ErrorText } from '../common/ErrorText'
import { Dialog } from './Dialog'

type Props = {
  vaultName: string
  encrypted: boolean
  busy?: boolean
  error?: string | null
  onConfirm: (password: string | null) => void
  onCancel: () => void
}

/**
 * Destructive delete gate: always type the vault name;
 * encrypted vaults also require the encryption password (no recovery without it).
 */
export function DeleteVaultDialog({
  vaultName,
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
    typedName.toLowerCase() === vaultName.toLowerCase()
  const passwordOk = !encrypted || password.length > 0

  return (
    <Dialog
      alert
      title={tr('Delete vault “{0}”?', vaultName)}
      message={
        encrypted
          ? tr('This permanently removes this encrypted local vault and all data in it. Enter the vault name and encryption password to confirm. There is no recovery without the password.')
          : tr('This permanently removes this local vault and all data in it. Type the vault name to confirm. This cannot be undone.')
      }
      className="password-modal"
      confirmLabel={busy ? tr('Deleting…') : tr('Delete')}
      danger
      canConfirm={nameMatches && passwordOk}
      busy={busy}
      onClose={onCancel}
      onSubmit={() => onConfirm(encrypted ? password : null)}
    >
      <label>
        <span>{tr('Type “{0}” to confirm', vaultName)}</span>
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
      <ErrorText>{error}</ErrorText>
    </Dialog>
  )
}
