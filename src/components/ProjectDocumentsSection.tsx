import {
  deleteProjectDocument,
  importProjectDocument,
  listProjectDocuments,
} from '../db/queries'
import { findSameDocument, resourceOwnerLabel } from '../db/resources'
import { DocumentsSection } from './DocumentsSection'

type Props = {
  projectId: string
  tick?: number
  onChanged?: () => void
  onFlash?: (message: string) => void
}

export function ProjectDocumentsSection({ projectId, ...rest }: Props) {
  return (
    <DocumentsSection
      {...rest}
      ownerKey={projectId}
      list={() => listProjectDocuments(projectId)}
      add={(file) => importProjectDocument({ project_id: projectId, ...file })}
      remove={deleteProjectDocument}
      alreadyOn={(content) => {
        const same = findSameDocument('project', projectId, content)
        return same ? resourceOwnerLabel(same) : null
      }}
    />
  )
}
