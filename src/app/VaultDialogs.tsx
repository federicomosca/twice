import { useState } from 'react'
import { CreateVaultDialog } from '../components/dialogs/CreateVaultDialog'
import { DeleteVaultDialog } from '../components/dialogs/DeleteVaultDialog'
import { ImportExportDialog } from '../components/dialogs/ImportExportDialog'
import { ImportWhereDialog } from '../components/dialogs/ImportWhereDialog'
import { NameDialog } from '../components/dialogs/NameDialog'
import { PasswordDialog } from '../components/dialogs/PasswordDialog'
import { readVaultSettings } from '../db/vaultSettings'
import { tr } from '../lib/i18n/tr'
import type { VaultMeta } from '../vault/registry'
import type { Vault } from './useVault'

/** The dialog about vaults that is open, if any. */
export function VaultDialogs({ vault }: { vault: Vault }) {
  const { dialog, busy, dialogError: error } = vault
  const close = () => {
    if (!busy) vault.showDialog(null)
  }

  switch (dialog?.type) {
    case 'create':
      return (
        <CreateVaultDialog
          busy={busy}
          vaults={vault.vaults}
          loadSettings={readVaultSettings}
          onCancel={close}
          onCreate={(name, settings) => void vault.create(name, settings)}
          onImport={(name, settings) => void vault.create(name, settings, true)}
        />
      )
    case 'rename':
      return (
        <RenameVault
          vault={dialog.vault}
          onCancel={close}
          onRename={(name) => void vault.rename(dialog.vault.id, name)}
        />
      )
    case 'delete':
      return (
        <DeleteVaultDialog
          vaultName={dialog.vault.name}
          encrypted={dialog.encrypted}
          busy={busy}
          error={error}
          onCancel={close}
          onConfirm={(password) => void vault.remove(dialog.vault, dialog.encrypted, password)}
        />
      )
    case 'importExport':
      return (
        <ImportExportDialog
          onExport={() => {
            close()
            void vault.exportFile()
          }}
          onImport={() => {
            close()
            vault.importFile()
          }}
          onClose={close}
        />
      )
    case 'importWhere':
      return (
        <ImportWhereDialog
          fileName={dialog.file.name}
          vaultName={vault.active.name}
          busy={busy}
          error={error}
          onPick={(where) => void vault.importTo(dialog.file, where)}
          onCancel={close}
        />
      )
    case 'importPassword':
      return (
        <PasswordDialog
          mode="import"
          busy={busy}
          error={error}
          onSubmit={(password) => void vault.importTo(dialog.file, dialog.where, password)}
          onCancel={close}
        />
      )
  }
  return null
}

function RenameVault({
  vault,
  onRename,
  onCancel,
}: {
  vault: VaultMeta
  onRename: (name: string) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(vault.name)
  return (
    <NameDialog
      title={tr('Rename vault')}
      label={tr('Vault name')}
      placeholder={tr('Vault name')}
      confirmLabel={tr('Rename')}
      value={name}
      onChange={setName}
      canConfirm={Boolean(name.trim())}
      onConfirm={() => onRename(name.trim())}
      onCancel={onCancel}
    />
  )
}
