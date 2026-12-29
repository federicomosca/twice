import { useState } from 'react'
import { createManualPage, linkTopic } from '../../db/manual'
import type { Tema } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { PromptDialog } from '../dialogs/PromptDialog'

type Props = {
  projectId: string
  temi: Tema[]
  onCreated: (pageId: string) => void
  onClose: () => void
}

/** Adds an area to the Knowledge, about a Topic if one is picked. */
export function NewAreaDialog({ projectId, temi, onCreated, onClose }: Props) {
  const [name, setName] = useState('')
  const [temaId, setTemaId] = useState('')

  const add = () => {
    if (!name.trim()) return
    const { id } = createManualPage(projectId, name)
    if (temaId) linkTopic(id, temaId)
    onCreated(id)
  }

  return (
    <PromptDialog
      title={tr('New area')}
      confirmLabel={tr('Add')}
      canConfirm={Boolean(name.trim())}
      onConfirm={add}
      onCancel={onClose}
    >
      <input
        autoFocus
        value={name}
        placeholder={tr('Area name')}
        aria-label={tr('Area name')}
        onChange={(e) => setName(e.target.value)}
      />
      {temi.length > 0 ? (
        <select
          value={temaId}
          aria-label={tr('Topic')}
          onChange={(e) => setTemaId(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
        >
          <option value="">{tr('No Topic')}</option>
          {temi.map((t) => (
            <option key={t.id} value={t.id}>{t.title}</option>
          ))}
        </select>
      ) : null}
    </PromptDialog>
  )
}
