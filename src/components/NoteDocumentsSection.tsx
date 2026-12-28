import {
  deleteNoteDocument,
  importNoteDocument,
  listNoteDocuments,
} from '../db/queries'
import { DocumentsSection } from './DocumentsSection'

type Props = {
  noteId: string
  tick?: number
  onChanged?: () => void
  onFlash?: (message: string) => void
}

export function NoteDocumentsSection({ noteId, ...rest }: Props) {
  return (
    <DocumentsSection
      {...rest}
      ownerKey={noteId}
      list={() => listNoteDocuments(noteId)}
      add={(file) => importNoteDocument({ note_id: noteId, ...file })}
      remove={deleteNoteDocument}
    />
  )
}
