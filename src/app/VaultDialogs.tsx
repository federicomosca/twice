import { useState } from 'react'
import { CreateWorkspaceDialog } from '../components/dialogs/CreateWorkspaceDialog'
import { DeleteWorkspaceDialog } from '../components/dialogs/DeleteWorkspaceDialog'
import { ImportExportDialog } from '../components/dialogs/ImportExportDialog'
import { NameDialog } from '../components/dialogs/NameDialog'
import { PasswordDialog } from '../components/dialogs/PasswordDialog'
import { readVaultSettings } from '../db/vaultSettings'
import { tr } from '../lib/i18n/tr'
import type { WorkspaceMeta } from '../lib/workspaces'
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
        <CreateWorkspaceDialog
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
        <DeleteWorkspaceDialog
          workspaceName={dialog.vault.name}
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
    case 'importPassword':
      return (
        <PasswordDialog
          mode="import"
          busy={busy}
          error={error}
          onSubmit={(password) => void vault.importEncrypted(dialog.text, password)}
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
  vault: WorkspaceMeta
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
