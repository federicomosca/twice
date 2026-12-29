import { useMemo } from 'react'
import { listDocumentTargets } from '../../db/documents'
import type { DocumentTarget } from '../../db/types'
import { tr } from '../../lib/i18n/tr'
import { IconItem, IconPenLine, IconProject, IconTopic } from '../common/KindIcons'
import { PickerDialog } from './PickerDialog'

type Props = {
  title: string
  onPick: (target: DocumentTarget) => void
  onCancel: () => void
}

const ICONS = {
  project: IconProject,
  topic: IconTopic,
  item: IconItem,
  note: IconPenLine,
}

/** Search projects, Topics, Items and notes, and pick one. */
export function DocumentTargetDialog({ title, onPick, onCancel }: Props) {
  const rows = useMemo(
    () =>
      listDocumentTargets().map((target) => {
        const Icon = ICONS[target.kind]
        return {
          ...target,
          key: `${target.kind}:${target.id}`,
          icon: <Icon className="kind-icon" />,
        }
      }),
    [],
  )
  return (
    <PickerDialog
      title={title}
      placeholder={tr('Search projects, Topics, Items and notes…')}
      empty={tr('Nothing matches.')}
      rows={rows}
      onPick={onPick}
      onCancel={onCancel}
    />
  )
}
