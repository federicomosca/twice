import { useState } from 'react'
import { listArtifactTags, rememberArtifactTag } from '../../db/vaultConfig'
import type { Item } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { ArtifactTagInput } from '../fields/ArtifactTagInput'
import { IconPipeline } from '../common/KindIcons'
import { Dialog } from '../dialogs/Dialog'
import { ToggleButton } from '../common/ToggleButton'

type Props = {
  item: Item
  onChange: (patch: Partial<Item>) => void
}

/**
 * Puts an Item in the Pipeline, whatever its status. The Pipeline shows the
 * name of its component (artifact): without one, it is asked first. Then it is
 * beside the button, where it can be changed or taken away.
 */
export function ItemRelease({ item, onChange }: Props) {
  const [asking, setAsking] = useState(false)
  const [draft, setDraft] = useState<string | null>(null)

  const release = (tag: string | null) => {
    const artifact = tag?.trim()
    if (!artifact) return
    onChange({ crm_artifact: artifact, to_release: true })
    setAsking(false)
  }

  return (
    <>
      <span className="item-release">
        {item.crm_artifact || item.to_release ? (
          <ArtifactTagInput
            // Remount when the value is set from outside (the dialog),
            // otherwise the field keeps showing its empty edit state.
            key={item.crm_artifact}
            id={`item-crm-artifact-${item.id}`}
            value={item.crm_artifact}
            tags={listArtifactTags()}
            onChange={(crm_artifact) => onChange({ crm_artifact })}
            onRemember={rememberArtifactTag}
          />
        ) : null}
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
        <Dialog
          title={tr('Component to release')}
          message={tr('Which component are you releasing (e.g. “script”)? It becomes the Item\'s artifact and is the name shown in Pipeline.')}
          confirmLabel={tr('Flag to release')}
          canConfirm={Boolean(draft?.trim())}
          onClose={() => setAsking(false)}
          onSubmit={() => release(draft)}
        >
          <div className="prompt-dialog-body">
            <ArtifactTagInput
              id={`item-release-artifact-${item.id}`}
              value={draft}
              tags={listArtifactTags()}
              onChange={setDraft}
              onRemember={rememberArtifactTag}
              onEnter={release}
            />
          </div>
        </Dialog>
      ) : null}
    </>
  )
}
