import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import {
  countProjectSectionData,
  updateProjectSectionFlags,
  type ProjectSectionKey,
} from '../../db/vaultConfig'
import { errorDetail } from '../../lib/errors'
import { tr } from '../../lib/i18n/tr'
import type { VaultEntityConfig } from '../../lib/vaultEntityConfig'
import { ConfirmDialog } from '../dialogs/ConfirmDialog'

type Props = {
  projectId: string
  config: VaultEntityConfig
}

/** Which sections the page of a project shows. */
export function ProjectFeatures({ projectId, config }: Props) {
  const { refresh, flash } = useApp()
  /** A section with saved data, waiting to be turned off. */
  const [hiding, setHiding] = useState<{ key: ProjectSectionKey; count: number } | null>(null)
  const labels: Record<ProjectSectionKey, string> = {
    project_urls: tr('URLs'),
    project_local_paths: tr('Local paths'),
    project_documents: tr('Documents'),
  }

  const turn = (key: ProjectSectionKey, on: boolean) => {
    try {
      updateProjectSectionFlags(projectId, { [key]: on })
      refresh()
    } catch (err) {
      flash(errorDetail(err))
    }
  }

  /** A section with saved data asks before it is hidden. */
  const toggle = (key: ProjectSectionKey, on: boolean) => {
    const count = on ? 0 : countProjectSectionData(projectId, key)
    if (count === 0) return turn(key, on)
    setHiding({ key, count })
  }

  return (
    <>
      <div className="feature-buttons" role="group" aria-label={tr('Additional features')}>
        {(Object.keys(labels) as ProjectSectionKey[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={Boolean(config[key])}
            onClick={() => toggle(key, !config[key])}
          >
            {labels[key]}
          </button>
        ))}
      </div>
      {hiding ? (
        <ConfirmDialog
          title={tr('Turn off {0}?', labels[hiding.key])}
          message={tr('This project has saved data that will be hidden ({0}). Nothing is deleted: turn it back on to see it again.', hiding.count)}
          confirmLabel={tr('Turn off')}
          danger={false}
          onCancel={() => setHiding(null)}
          onConfirm={() => {
            turn(hiding.key, false)
            setHiding(null)
          }}
        />
      ) : null}
    </>
  )
}
