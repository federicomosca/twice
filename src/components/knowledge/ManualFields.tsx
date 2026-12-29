import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { createManualField, deleteManualField, updateManualField } from '../../db/manual'
import type { ManualField } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { ConfirmDialog } from '../dialogs/ConfirmDialog'
import { DeleteButton } from '../common/DeleteButton'
import { IconPlus } from '../common/KindIcons'

type Props = {
  projectId: string
  fields: ManualField[]
}

/** The properties of a project in its Knowledge: a name and a value each. */
export function ManualFields({ projectId, fields }: Props) {
  const { refresh } = useApp()
  /** The field just added, to start typing its name. */
  const [added, setAdded] = useState('')
  const [deleting, setDeleting] = useState<ManualField | null>(null)

  const update = (id: string, patch: { name?: string; value?: string }) => {
    updateManualField(id, patch)
    refresh()
  }
  const remove = (id: string) => {
    deleteManualField(id)
    setDeleting(null)
    refresh()
  }

  return (
    <>
      {fields.length > 0 ? (
        <div className="manual-sheet">
          {fields.map((f) => (
            <div className="manual-field" key={f.id}>
              <input
                autoFocus={f.id === added}
                value={f.name}
                placeholder={tr('Property name')}
                aria-label={tr('Property name')}
                onChange={(e) => update(f.id, { name: e.target.value })}
              />
              <textarea
                // Grows with its text (field-sizing in the stylesheet).
                rows={1}
                value={f.value}
                aria-label={f.name || tr('Value')}
                placeholder={tr('Value')}
                onChange={(e) => update(f.id, { value: e.target.value })}
              />
              <DeleteButton
                label={`${tr('Delete')} · ${f.name}`}
                onClick={() => (f.value.trim() ? setDeleting(f) : remove(f.id))}
              />
            </div>
          ))}
        </div>
      ) : null}
      <button
        type="button"
        className="ghost add-action"
        onClick={() => {
          setAdded(createManualField(projectId))
          refresh()
        }}
      >
        <IconPlus className="kind-icon" />{tr('Property')}</button>

      {deleting ? (
        <ConfirmDialog
          title={tr('Delete the property “{0}”?', deleting.name)}
          message={tr('Its text is lost.')}
          confirmLabel={tr('Delete')}
          onCancel={() => setDeleting(null)}
          onConfirm={() => remove(deleting.id)}
        />
      ) : null}
    </>
  )
}
