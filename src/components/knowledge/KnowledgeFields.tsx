import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { createKnowledgeField, deleteKnowledgeField, updateKnowledgeField } from '../../db/knowledge'
import type { KnowledgeField } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { DeleteButton } from '../common/DeleteButton'
import { AddButton } from '../common/AddButton'

type Props = {
  projectId: string
  fields: KnowledgeField[]
}

/** The properties of a project in its Knowledge: a name and a value each. */
export function KnowledgeFields({ projectId, fields }: Props) {
  const { refresh, askDelete } = useApp()
  /** The field just added, to start typing its name. */
  const [added, setAdded] = useState('')

  const update = (id: string, patch: { name?: string; value?: string }) => {
    updateKnowledgeField(id, patch)
    refresh()
  }
  const remove = (field: KnowledgeField) => {
    const run = () => deleteKnowledgeField(field.id)
    if (field.value.trim()) {
      return askDelete({
        title: tr('Delete the property “{0}”?', field.name),
        message: tr('Its text is lost.'),
        run,
      })
    }
    run()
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
                onClick={() => remove(f)}
              />
            </div>
          ))}
        </div>
      ) : null}
      <AddButton
        onClick={() => {
          setAdded(createKnowledgeField(projectId))
          refresh()
        }}
      >
        {tr('Property')}
      </AddButton>
    </>
  )
}
