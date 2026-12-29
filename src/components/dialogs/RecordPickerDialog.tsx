import { useMemo } from 'react'
import { listDocumentTargets } from '../../db/documents'
import type { DocumentTarget } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { IconBook, IconItem, IconPenLine, IconProject, IconTopic } from '../common/KindIcons'
import { PickerDialog } from './PickerDialog'

type Props = {
  title: string
  /** Only these kinds of record; all when left out. */
  kinds?: DocumentTarget['kind'][]
  placeholder?: string
  onPick: (target: DocumentTarget) => void
  onCancel: () => void
}

const ICONS = {
  project: IconProject,
  topic: IconTopic,
  item: IconItem,
  note: IconPenLine,
  'book-page': IconBook,
}

/** Search the records that can hold a document, and pick one. */
export function RecordPickerDialog({
  title,
  kinds,
  placeholder = tr('Search projects, Topics, Items, notes and pages…'),
  onPick,
  onCancel,
}: Props) {
  const rows = useMemo(
    () =>
      listDocumentTargets()
        .filter((target) => !kinds || kinds.includes(target.kind))
        .map((target) => {
          const Icon = ICONS[target.kind]
          return {
            ...target,
            key: `${target.kind}:${target.id}`,
            icon: <Icon className="kind-icon" />,
          }
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  return (
    <PickerDialog
      title={title}
      placeholder={placeholder}
      empty={tr('Nothing matches.')}
      rows={rows}
      onPick={onPick}
      onCancel={onCancel}
    />
  )
}
