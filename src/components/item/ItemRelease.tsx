import { useState } from 'react'
import { listArtifactTags, rememberArtifactTag } from '../../db/vaultConfig'
import type { Item } from '../../db/types'
import { parseCrmArtifact } from '../../lib/crmArtifact'
import { tr } from '../../lib/i18n/tr'
import { ArtifactTagInput } from '../fields/ArtifactTagInput'
import { IconPipeline } from '../common/KindIcons'
import { PromptDialog } from '../dialogs/PromptDialog'
import { ToggleButton } from '../common/ToggleButton'

type Props = {
  item: Item
  onChange: (patch: Partial<Item>) => void
}

/**
 * Puts an Item in the Pipeline, whatever its status. The Pipeline shows the
 * name of its component (artifact): without one, it is asked first.
 */
export function ItemRelease({ item, onChange }: Props) {
  const [asking, setAsking] = useState(false)
  const [draft, setDraft] = useState<string | null>(null)

  const release = (tag: string | null) => {
    const artifact = parseCrmArtifact(tag ?? '')
    if (!artifact) return
    onChange({ crm_artifact: artifact, to_release: true })
    setAsking(false)
  }

  return (
    <>
      <span className="item-release">
        <ToggleButton
          pressed={item.to_release}
          onChange={(on) => {
            if (on && !item.crm_artifact?.trim()) {
              setDraft(null)
              setAsking(true)
            } else {
              onChange({ to_release: on })
            }
          }}
        ><IconPipeline className="kind-icon" />{tr('Release artifact')}</ToggleButton>
      </span>

      {asking ? (
        <PromptDialog
          title={tr('Component to release')}
          message={tr('Which component are you releasing (e.g. “script”)? It becomes the Item\'s artifact and is the name shown in Pipeline.')}
          confirmLabel={tr('Flag to release')}
          canConfirm={Boolean(draft?.trim())}
          onCancel={() => setAsking(false)}
          onConfirm={() => release(draft)}
        >
          <ArtifactTagInput
            id={`item-release-artifact-${item.id}`}
            value={draft}
            tags={listArtifactTags()}
            onChange={setDraft}
            onRemember={rememberArtifactTag}
            onEnter={release}
          />
        </PromptDialog>
      ) : null}
    </>
  )
}
