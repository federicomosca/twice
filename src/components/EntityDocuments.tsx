import { useState } from 'react'
import {
  deleteEntityDocument,
  documentsOn,
  importEntityDocument,
  listEntityDocuments,
  setDocumentsOn,
} from '../db/queries'
import type { DocumentOwnerKind } from '../db/types'
import { findSameDocument, resourceOwnerLabel } from '../db/resources'
import { tr } from '../lib/i18n/tr'
import { ConfirmDialog } from './ConfirmDialog'
import { DocumentsSection } from './DocumentsSection'
import { MultiPicklist } from './MultiPicklist'

type Props = {
  ownerKind: DocumentOwnerKind
  ownerId: string
  tick?: number
  onChanged?: () => void
  onFlash?: (message: string) => void
}

/** The Documents switch of a Topic or an Item, and the section it turns on. */
export function EntityDocuments({
  ownerKind,
  ownerId,
  tick,
  onChanged,
  onFlash,
}: Props) {
  /** Saved files that turning the section off would hide. */
  const [hiding, setHiding] = useState(0)
  const on = documentsOn(ownerKind, ownerId)
  const set = (value: boolean) => {
    setDocumentsOn(ownerKind, ownerId, value)
    onChanged?.()
  }

  return (
    <>
      <div className="meta-row meta-row-edit">
        <MultiPicklist
          label={tr('Additional features')}
          options={[{ key: 'documents' as const, label: tr('Documents'), on }]}
          onToggle={(_, value) => {
            const count = value
              ? 0
              : listEntityDocuments(ownerKind, ownerId).length
            if (count === 0) {
              set(value)
              return
            }
            setHiding(count)
            return false
          }}
        />
      </div>

      {hiding ? (
        <ConfirmDialog
          title={tr('Turn off {0}?', tr('Documents'))}
          message={tr('Turning this off hides saved data ({0}). Nothing is deleted: turn it back on to see it again.', hiding)}
          confirmLabel={tr('Turn off')}
          danger={false}
          onCancel={() => setHiding(0)}
          onConfirm={() => {
            set(false)
            setHiding(0)
          }}
        />
      ) : null}

      {on ? (
        <DocumentsSection
          ownerKey={`${ownerKind}:${ownerId}`}
          tick={tick}
          onChanged={onChanged}
          onFlash={onFlash}
          list={() => listEntityDocuments(ownerKind, ownerId)}
          add={(file) =>
            importEntityDocument({
              owner_kind: ownerKind,
              owner_id: ownerId,
              ...file,
            })
          }
          remove={deleteEntityDocument}
          alreadyOn={(content) => {
            const same = findSameDocument(ownerKind, ownerId, content)
            return same ? resourceOwnerLabel(same) : null
          }}
        />
      ) : null}
    </>
  )
}
