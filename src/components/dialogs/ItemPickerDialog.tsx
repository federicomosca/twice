import { useMemo } from 'react'
import { useApp } from '../../app/AppContext'
import type { Tree } from '../../db/types'
import { compareStatus, compareText } from '../../lib/sort'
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

function collect(tree: Tree) {
  return treeProjects(tree)
    .flatMap(({ project }) =>
      projectItems(project).map(({ item, topic }) => ({
        item,
        context: `${project.name} › ${topic?.title ?? tr('Quick Items')}`,
      })),
    )
    .sort((a, b) => compareStatus(a.item, b.item) || compareText(a.item.title, b.item.title))
    .map(({ item, context }) => ({
      key: item.id,
      icon: <StatusMark status={item.status} toRelease={item.to_release} stage={item.stage} />,
      title: item.title,
      context,
    }))
}

/** Search every Item of the vault and pick one (e.g. to save a free timer on it). */
export function ItemPickerDialog({ title, subtitle, confirmHint, onPick, onCancel }: Props) {
  const { tree } = useApp()
  return (
    <PickerDialog
      title={title}
      subtitle={subtitle}
      placeholder={tr('Search Items…')}
      empty={tr('No matching Items.')}
      hint={confirmHint}
      rows={useMemo(() => collect(tree), [tree])}
      onPick={(row) => onPick(row.key)}
      onCancel={onCancel}
    />
  )
}
