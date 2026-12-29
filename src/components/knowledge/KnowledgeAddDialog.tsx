import { useState } from 'react'
import { addTopicToKnowledge, createKnowledgePage, listKnowledgePages, skipKnowledgeFor } from '../../db/knowledge'
import type { Topic } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { Dialog } from '../dialogs/Dialog'

type Props = {
  topic: Topic
  /** True when the Topic has just closed: “Not needed” is offered. */
  closing: boolean
  onClose: () => void
  onAdded: () => void
}

/** “Add to Knowledge?” — a few lines about a Topic, into one area. */
export function KnowledgeAddDialog({ topic, closing, onClose, onAdded }: Props) {
  const [pages] = useState(() => listKnowledgePages(topic.project_id))
  const [areaId, setAreaId] = useState(pages[0]?.id ?? '')
  const [areaName, setAreaName] = useState('')
  const [text, setText] = useState('')
  const canAdd = !!text.trim() && !!(areaId || areaName.trim())

  const add = () => {
    const target = areaId || createKnowledgePage(topic.project_id, areaName).id
    addTopicToKnowledge(target, topic.id, text)
    onAdded()
    onClose()
  }

  return (
    <Dialog
      title={tr('Add to Knowledge?')}
      message={
        closing ? tr('You closed “{0}”. What does the software do now?', topic.title) : topic.title
      }
      className="knowledge-dialog"
      onClose={onClose}
      closeOnClickOutside={false}
      canConfirm={canAdd}
      onSubmit={add}
      actions={
        <>
          {closing ? (
            <button
              type="button"
              className="ghost knowledge-skip"
              onClick={() => {
                skipKnowledgeFor(topic.id)
                onClose()
              }}
            >{tr('Not needed')}</button>
          ) : null}
          <button type="button" className="ghost" onClick={onClose}>
            {closing ? tr('Later') : tr('Cancel')}
          </button>
          <button type="submit" disabled={!canAdd}>{tr('Add')}</button>
        </>
      }
    >
      <div className="prompt-dialog-body">
        <textarea
          autoFocus
          rows={5}
          value={text}
          aria-label={tr('Text for Knowledge')}
          onChange={(e) => setText(e.target.value)}
        />
        {pages.length > 0 ? (
          <select
            value={areaId}
            aria-label={tr('Area')}
            onChange={(e) => setAreaId(e.target.value)}
            // As in a field: Enter confirms, when there is something to add.
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              e.currentTarget.form?.requestSubmit()
            }}
          >
            {pages.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
            <option value="">{tr('New area…')}</option>
          </select>
        ) : null}
        {areaId ? null : (
          <input
            value={areaName}
            placeholder={tr('New area')}
            aria-label={tr('New area')}
            onChange={(e) => setAreaName(e.target.value)}
          />
        )}
      </div>
    </Dialog>
  )
}
