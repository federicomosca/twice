import { useMemo } from 'react'
import { useApp } from '../../app/AppContext'
import { listProjectsWithKnowledge } from '../../db/knowledge'
import { tr } from '../../lib/i18n/tr'
import { IconKnowledge } from '../common/KindIcons'
import { PageHeader } from '../common/PageHeader'

/** The projects with something written in their Knowledge. */
export function ManualsView() {
  const { open, tick } = useApp()
  const projects = useMemo(() => {
    void tick
    return listProjectsWithKnowledge()
  }, [tick])
  return (
    <div className="pane books-pane">
      <PageHeader title={tr('Project Knowledge')} help="knowledge" fallback={{ kind: 'books' }} />
      {projects.length === 0 ? (
        <p className="empty-hint">{tr('No Knowledge yet. You write it from the page of a project.')}</p>
      ) : null}
      <ul className="list-rows">
        {projects.map(({ projectId, name }) => (
          <li key={projectId} className="list-row">
            <button
              type="button"
              className="list-row-open"
              onClick={() => open({ kind: 'knowledge', id: projectId })}
            >
              <IconKnowledge className="kind-icon" />
              <span className="list-row-name one-line">{name}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
