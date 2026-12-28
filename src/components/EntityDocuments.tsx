import {
  deleteEntityDocument,
  documentsOn,
  importEntityDocument,
  listEntityDocuments,
} from '../db/queries'
import type { DocumentOwnerKind } from '../db/types'
import { findSameDocument, resourceOwnerLabel } from '../db/resources'
import { DocumentsSection } from './DocumentsSection'

type Props = {
  ownerKind: DocumentOwnerKind
  ownerId: string
  tick?: number
  onChanged?: () => void
  onFlash?: (message: string) => void
}

/** The Documents of a Topic or an Item, when turned on in EntityFeatures. */
export function EntityDocuments({
  ownerKind,
  ownerId,
  tick,
  onChanged,
  onFlash,
}: Props) {
  if (!documentsOn(ownerKind, ownerId)) return null
  return (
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
  )
}
