import { sectionOn } from '../../db/sections'
import type { Owner } from '../../db/types'
import { formatDateTime } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { DocumentsSection } from './DocumentsSection'
import { EntityLinksSection } from './EntityLinksSection'
import { SectionSwitches } from './SectionSwitches'

/** URLs, local paths and documents: those the page shows. */
export function RecordSections({ owner }: { owner: Owner }) {
  return (
    <>
      <EntityLinksSection
        owner={owner}
        kinds={(['url', 'path'] as const).filter((link) => sectionOn(owner, link))}
      />
      {sectionOn(owner, 'documents') ? <DocumentsSection place={owner} /> : null}
    </>
  )
}

type Dated = { id: string; created_at: string; updated_at?: string }

export function RecordDates({ record }: { record: Dated }) {
  return (
    <p className="page-timestamps">
      <span>{tr('created ')}{formatDateTime(record.created_at)}</span>
      {record.updated_at ? (
        <span>{tr('updated ')}{formatDateTime(record.updated_at)}</span>
      ) : null}
    </p>
  )
}

/** The end of the page of a Topic or an Item. */
export function RecordFoot({ kind, record }: { kind: 'topic' | 'item'; record: Dated }) {
  const owner = { kind, id: record.id }
  return (
    <>
      <div className="topic-foot">
        <SectionSwitches owner={owner} />
        <RecordDates record={record} />
      </div>
      <RecordSections owner={owner} />
    </>
  )
}
