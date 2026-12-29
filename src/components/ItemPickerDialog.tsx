import { useMemo } from 'react'
import { listTree, listUnassignedTreeProjects } from '../db/projects'
import type { Item, TreeProject } from '../db/types'
import { StatusMark } from './StatusMark'
import { PickerDialog } from './PickerDialog'
import { tr } from '../lib/i18n/tr'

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
  const rows: { item: Item; context: string }[] = []
  const visit = (project: TreeProject) => {
    for (const tema of project.temi) {
      for (const item of tema.items) rows.push({ item, context: `${project.name} › ${tema.title}` })
    }
    for (const item of project.looseItems) {
      rows.push({ item, context: `${project.name} › ${tr('Quick Items')}` })
    }
  }
  for (const account of listTree()) account.projects.forEach(visit)
  listUnassignedTreeProjects().forEach(visit)
  return rows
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
