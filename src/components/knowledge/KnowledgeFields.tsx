import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { createKnowledgeField, deleteKnowledgeField, updateKnowledgeField } from '../../db/knowledge'
import type { KnowledgeField } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { ConfirmDialog } from '../dialogs/ConfirmDialog'
import { DeleteButton } from '../common/DeleteButton'
import { IconPlus } from '../common/KindIcons'

type Props = {
  projectId: string
  fields: KnowledgeField[]
}

/** The properties of a project in its Knowledge: a name and a value each. */
export function KnowledgeFields({ projectId, fields }: Props) {
  const { refresh } = useApp()
  /** The field just added, to start typing its name. */
  const [added, setAdded] = useState('')
  const [deleting, setDeleting] = useState<KnowledgeField | null>(null)

  const update = (id: string, patch: { name?: string; value?: string }) => {
    updateKnowledgeField(id, patch)
    refresh()
  }
  const remove = (id: string) => {
    deleteKnowledgeField(id)
    setDeleting(null)
    refresh()
  }

  return (
    <>
      {fields.length > 0 ? (
        <div className="knowledge-sheet">
          {fields.map((f) => (
            <div className="knowledge-field" key={f.id}>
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
          setAdded(createKnowledgeField(projectId))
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
