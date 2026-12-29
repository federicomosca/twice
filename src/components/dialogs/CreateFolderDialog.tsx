import type { useMissingFolder } from '../../hooks/useMissingFolder'
import { tr } from '../../lib/i18n/tr'
import { ConfirmDialog } from './ConfirmDialog'

type Props = {
  folder: ReturnType<typeof useMissingFolder>
  onCreated: () => void
}

/** “Create the folder?”, once a check has found it missing. */
export function CreateFolderDialog({ folder, onCreated }: Props) {
  if (!folder.missing) return null
  return (
    <ConfirmDialog
      title={tr('Create the folder?')}
      message={tr('This folder does not exist: {0}', folder.missing)}
      confirmLabel={tr('Create')}
      danger={false}
      onCancel={folder.dismiss}
      onConfirm={() =>
        void folder.create().then((created) => {
          if (created) onCreated()
        })
      }
    />
  )
}
