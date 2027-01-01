import { useState } from 'react'
import type { ImportWhere } from '../../app/useVault'
import { isDesktopApp } from '../../lib/desktop'
import { tr } from '../../lib/i18n/tr'
import { ErrorText } from '../common/ErrorText'
import { Dialog } from './Dialog'

type Props = {
  fileName: string
  /** The open vault, which already has data. */
  vaultName: string
  busy: boolean
  error: string | null
  onPick: (where: ImportWhere) => void
  onCancel: () => void
}

/** Import into a vault that has data: beside it, together with it, or in its place. */
export function ImportWhereDialog({ fileName, vaultName, busy, error, onPick, onCancel }: Props) {
  const [kind, setKind] = useState<ImportWhere['kind']>('new')
  const [name, setName] = useState(tr('Imported vault'))
  const backup = isDesktopApp() ? ` ${tr('A backup of “{0}” is saved first.', vaultName)}` : ''

  const ways = [
    { id: 'new', label: tr('Into a new vault'), hint: tr('“{0}” does not change. You switch between the two from the sidebar.', vaultName) },
    {
      id: 'add',
      label: tr('Add to this vault'),
      hint: tr('What is already here stays as it is. Accounts with the same name become one.') + backup,
    },
    {
      id: 'replace',
      label: tr('Replace this vault'),
      hint: tr('Everything in “{0}” leaves it and the content of the file takes its place.', vaultName) + backup,
    },
  ] as const

  return (
    <Dialog
      title={tr('Import into a vault with data')}
      message={tr('The vault “{0}” already has data. Where does the content of “{1}” go?', vaultName, fileName)}
      className="import-where-dialog"
      confirmLabel={busy ? tr('Working…') : kind === 'replace' ? tr('Replace') : tr('Import')}
      danger={kind === 'replace'}
      canConfirm={kind !== 'new' || Boolean(name.trim())}
      busy={busy}
      onSubmit={() => onPick(kind === 'new' ? { kind, name: name.trim() } : { kind })}
      onClose={onCancel}
    >
      <div className="import-ways" role="radiogroup" aria-label={tr('Import')}>
        {ways.map(({ id, label, hint }) => (
          <label key={id} className="import-way">
            <input
              type="radio"
              name="import-where"
              autoFocus={id === 'new'}
              checked={kind === id}
              disabled={busy}
              onChange={() => setKind(id)}
            />
            <span>
              <strong>{label}</strong>
              <small>{hint}</small>
            </span>
          </label>
        ))}
      </div>
      {kind === 'new' ? (
        <label>
          <span>{tr('Vault name')}</span>
          <input value={name} disabled={busy} onChange={(e) => setName(e.target.value)} />
        </label>
      ) : null}
      <ErrorText>{error}</ErrorText>
    </Dialog>
  )
}
