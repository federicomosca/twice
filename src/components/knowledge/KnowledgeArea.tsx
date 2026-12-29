import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import {
  deleteKnowledgePage,
  linkTopic,
  listPageTopics,
  unlinkTopic,
  updateKnowledgePage,
} from '../../db/knowledge'
import type { KnowledgePage, Topic } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { featureOutline } from '../../lib/knowledgeOutline'
import { DeleteButton } from '../common/DeleteButton'
import { LinkChip } from '../common/LinkChip'
import { NotesEditor } from '../notes/NotesEditor'
import { TitleInput } from '../common/TitleInput'

type Props = {
  page: KnowledgePage
  topics: Topic[]
  onOpenTopic: (id: string) => void
}

/** An area of the Knowledge: its name, the Topics it comes from and its text. */
export function KnowledgeArea({ page, topics, onOpenTopic }: Props) {
  const { refresh, askDelete } = useApp()
  /** Changes when the outline is written, to reload the editor. */
  const [outlined, setOutlined] = useState(false)

  const linked = listPageTopics(page.id)
  const free = topics.filter((t) => !linked.some((topic) => topic.id === t.id))

  const update = (patch: { title?: string; body?: string }) => {
    updateKnowledgePage(page.id, patch)
    refresh()
  }

  return (
    <>
      <div className="knowledge-page-head">
        <TitleInput
          value={page.title}
          aria-label={tr('Area name')}
          onChange={(title) => update({ title })}
        />
        <DeleteButton
          onClick={() =>
            askDelete({
              title: tr('Delete the area “{0}”?', page.title),
              message: tr('Its text is removed. The Topics it links stay where they are.'),
              run: () => deleteKnowledgePage(page.id),
            })
          }
        />
      </div>

      <div className="knowledge-topics">
        <span className="knowledge-topics-label">{tr('Topic')}</span>
        {linked.map((t) => (
          <LinkChip
            key={t.id}
            title={t.title}
            onOpen={() => onOpenTopic(t.id)}
            onUnlink={() => {
              unlinkTopic(page.id, t.id)
              refresh()
            }}
          />
        ))}
        {free.length > 0 ? (
          <select
            value=""
            aria-label={tr('Topic')}
            onChange={(e) => {
              linkTopic(page.id, e.target.value)
              refresh()
            }}
          >
            <option value="">+ {tr('Topic')}</option>
            {free.map((t) => (
              <option key={t.id} value={t.id}>{t.title}</option>
            ))}
          </select>
        ) : null}
      </div>

      {page.body.trim() ? null : (
        <button
          type="button"
          className="ghost knowledge-outline"
          onClick={() => {
            update({ body: featureOutline() })
            setOutlined(!outlined)
          }}
        >{tr('Insert the outline of a feature')}</button>
      )}
      <NotesEditor
        key={String(outlined)}
        value={page.body}
        // As tall as its text.
        rows={3}
        aria-label={tr('Area text')}
        onChange={(body) => update({ body })}
      />
    </>
  )
}
