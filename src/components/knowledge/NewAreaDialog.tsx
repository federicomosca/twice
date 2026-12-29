import { useState } from 'react'
import { createKnowledgePage, linkTopic } from '../../db/knowledge'
import type { Topic } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { Dialog } from '../dialogs/Dialog'

type Props = {
  projectId: string
  topics: Topic[]
  onCreated: (pageId: string) => void
  onClose: () => void
}

/** Adds an area to the Knowledge, about a Topic if one is picked. */
export function NewAreaDialog({ projectId, topics, onCreated, onClose }: Props) {
  const [name, setName] = useState('')
  const [topicId, setTopicId] = useState('')

  const add = () => {
    const { id } = createKnowledgePage(projectId, name)
    if (topicId) linkTopic(id, topicId)
    onCreated(id)
  }

  return (
    <Dialog
      title={tr('New area')}
      confirmLabel={tr('Add')}
      canConfirm={Boolean(name.trim())}
      onSubmit={add}
      onClose={onClose}
    >
      <div className="prompt-dialog-body">
        <input
          autoFocus
          value={name}
          placeholder={tr('Area name')}
          aria-label={tr('Area name')}
          onChange={(e) => setName(e.target.value)}
        />
        {topics.length > 0 ? (
          <select
            value={topicId}
            aria-label={tr('Topic')}
            onChange={(e) => setTopicId(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              if (name.trim()) add()
            }}
          >
            <option value="">{tr('No Topic')}</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>{t.title}</option>
            ))}
          </select>
        ) : null}
      </div>
    </Dialog>
  )
}
