import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import { listProjectResources } from '../../db/resources'
import type { Project } from '../../db/types'
import { errorDetail } from '../../lib/errors'
import { tr } from '../../lib/i18n/tr'
import { exportKnowledgeDocument } from '../../lib/knowledgeExport'
import { Dialog } from '../dialogs/Dialog'

/** Saves the Knowledge of a project as a document. */
export function KnowledgeExport({ project }: { project: Project }) {
  const { flash } = useApp()
  const [asking, setAsking] = useState(false)
  // Left out unless asked: links may be internal or reserved.
  const [withResources, setWithResources] = useState(false)

  const save = async () => {
    setAsking(false)
    try {
      const path = await exportKnowledgeDocument(project, withResources)
      if (path) flash(tr('Saved to {0}', path), path)
    } catch (err) {
      flash(errorDetail(err))
    }
  }

  return (
    <>
      <button
        type="button"
        title={tr('An open document (.odt) to keep editing')}
        onClick={() => {
          setWithResources(false)
          // Nothing to ask about without resources.
          if (listProjectResources(project.id).some((r) => r.value.trim())) setAsking(true)
          else void save()
        }}
      >{tr('Export document')}</button>

      {asking ? (
        <Dialog
          title={tr('Export document')}
          confirmLabel={tr('Export')}
          onSubmit={() => void save()}
          onClose={() => setAsking(false)}
        >
          <div className="prompt-dialog-body">
            <label className="knowledge-with-resources">
              <input
                autoFocus
                type="checkbox"
                checked={withResources}
                onChange={(e) => setWithResources(e.target.checked)}
              />
              {tr('Include resources')}
            </label>
          </div>
        </Dialog>
      ) : null}
    </>
  )
}
