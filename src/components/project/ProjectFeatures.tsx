import { useState } from 'react'
import { useApp } from '../../app/AppContext'
import {
  countProjectSectionData,
  updateProjectSectionFlags,
  type ProjectSectionKey,
} from '../../db/vaultConfig'
import { errorDetail } from '../../lib/errors'
import { tr } from '../../lib/i18n/tr'
import type { WorkspaceEntityConfig } from '../../lib/workspaceEntityConfig'
import { ConfirmDialog } from '../dialogs/ConfirmDialog'
import { MultiPicklist } from '../fields/MultiPicklist'

type Props = {
  projectId: string
  config: WorkspaceEntityConfig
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

  return (
    <>
      <MultiPicklist
        label={tr('Additional features')}
        options={(Object.keys(labels) as ProjectSectionKey[]).map((key) => ({
          key,
          label: labels[key],
          on: Boolean(config[key]),
        }))}
        onToggle={(key, on) => {
          const count = on ? 0 : countProjectSectionData(projectId, key)
          if (count === 0) return turn(key, on)
          setHiding({ key, count })
          return false
        }}
      />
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
