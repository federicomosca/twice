import { useApp } from '../../app/AppContext'
import { knowledgePagesCiting } from '../../db/knowledge'
import type { Source } from '../../db/placeText'
import { tr } from '../../lib/i18n/tr'
import { IconKnowledge } from '../common/KindIcons'

/** The areas of the Knowledge that come from a Topic or an Item; nothing when there are none. */
export function KnowledgeLinks({ about }: { about: Source }) {
  const { open } = useApp()
  const areas = knowledgePagesCiting(about)
  if (areas.length === 0) return null
  return (
    <div className="topic-knowledge">
      <span>{tr('Described in Knowledge:')}</span>
      {areas.map((area) => (
        <button
          key={area.id}
          type="button"
          className="knowledge-open"
          onClick={() => open({ kind: 'knowledge', id: area.project_id, pageId: area.id })}
        >
          <IconKnowledge className="kind-icon" />{area.title}
        </button>
      ))}
    </div>
  )
}
