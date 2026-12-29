import { sectionOn } from '../../db/sections'
import type { Owner } from '../../db/types'
import { formatDateTime } from '../../lib/formatDate'
import { tr } from '../../lib/i18n/tr'
import { DocumentsSection } from './DocumentsSection'
import { EntityLinksSection } from './EntityLinksSection'
import { SectionSwitches } from './SectionSwitches'

type Props = {
  kind: Owner['kind']
  record: { id: string; created_at: string; updated_at?: string }
}

/** The end of the page of a project, a Topic or an Item: its dates, and the sections it shows. */
export function RecordFoot({ kind, record }: Props) {
  const owner = { kind, id: record.id }
  return (
    <>
      <div className="topic-foot">
        <SectionSwitches owner={owner} />
        <p className="page-timestamps">
          <span>{tr('created ')}{formatDateTime(record.created_at)}</span>
          {record.updated_at ? (
            <span>{tr('updated ')}{formatDateTime(record.updated_at)}</span>
          ) : null}
        </p>
      </div>
      <EntityLinksSection
        owner={owner}
        kinds={(['url', 'path'] as const).filter((link) => sectionOn(owner, link))}
      />
      {sectionOn(owner, 'documents') ? <DocumentsSection place={owner} /> : null}
    </>
  )
}
