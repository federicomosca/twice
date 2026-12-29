import { useMemo } from 'react'
import { listTree, listUnassignedTreeProjects } from '../../db/projects'
import { projectItems, treeProjects } from '../../lib/tree'
import { StatusMark } from '../common/StatusMark'
import { PickerDialog } from './PickerDialog'
import { tr } from '../../lib/i18n/tr'

type Props = {
  title: string
  subtitle?: string
  confirmHint?: string
  onPick: (itemId: string) => void
  onCancel: () => void
}

const STATUS_RANK: Record<string, number> = {
  in_progress: 0,
  todo: 1,
  suspended: 2,
  done: 3,
}

function collect() {
  return treeProjects(listTree(), listUnassignedTreeProjects())
    .flatMap(({ project }) =>
      projectItems(project).map(({ item, topic }) => ({
        item,
        context: `${project.name} › ${topic?.title ?? tr('Quick Items')}`,
      })),
    )
    .sort(
      (a, b) =>
        (STATUS_RANK[a.item.status] ?? 9) - (STATUS_RANK[b.item.status] ?? 9) ||
        a.item.title.localeCompare(b.item.title, undefined, { sensitivity: 'base' }),
    )
    .map(({ item, context }) => ({
      key: item.id,
      icon: <StatusMark status={item.status} toRelease={item.to_release} stage={item.stage} />,
      title: item.title,
      context,
    }))
}

/** Search every Item of the vault and pick one (e.g. to save a free timer on it). */
export function ItemPickerDialog({ title, subtitle, confirmHint, onPick, onCancel }: Props) {
  return (
    <PickerDialog
      title={title}
      subtitle={subtitle}
      placeholder={tr('Search Items…')}
      empty={tr('No matching Items.')}
      hint={confirmHint}
      rows={useMemo(collect, [])}
      onPick={(row) => onPick(row.key)}
      onCancel={onCancel}
    />
  )
}
