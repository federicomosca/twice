import { documentsOn } from '../../db/documents'
import { linksOn } from '../../db/links'
import type { DocumentOwnerKind } from '../../db/types'
import { formatDateTime } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { DocumentsSection } from './DocumentsSection'
import { EntityFeatures } from './EntityFeatures'
import { EntityLinksSection } from './EntityLinksSection'

type Props = {
  kind: DocumentOwnerKind
  record: { id: string; created_at: string; updated_at: string }
}

/** The end of the page of a Topic or an Item: its dates, and the links and documents it shows. */
export function RecordFoot({ kind, record }: Props) {
  const owner = { kind, id: record.id }
  return (
    <>
      <div className="topic-foot">
        <EntityFeatures owner={owner} />
        <p className="page-timestamps">
          <span>{tr('created ')}{formatDateTime(record.created_at)}</span>
          <span>{tr('updated ')}{formatDateTime(record.updated_at)}</span>
        </p>
      </div>
      <EntityLinksSection
        owner={owner}
        kinds={(['url', 'path'] as const).filter((link) => linksOn(kind, record.id, link))}
      />
      {documentsOn(kind, record.id) ? <DocumentsSection place={owner} /> : null}
    </>
  )
}
