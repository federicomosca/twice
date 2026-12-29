import type { ItemType, TemaType } from '../../db/types'
import { IconBugFix, IconCr, IconEvo } from './KindIcons'

function ItemTypeIcon({
  type,
  className,
}: {
  type: ItemType
  className?: string
}) {
  const cls = className ?? 'kind-icon item-type-icon'
  if (type === 'bug_fix') return <IconBugFix className={cls} />
  if (type === 'evo') return <IconEvo className={cls} />
  if (type === 'cr') return <IconCr className={cls} />
  return null
}

function TemaTypeIcon({
  type,
  className,
}: {
  type: TemaType
  className?: string
}) {
  if (type === 'mixed') return null
  return <ItemTypeIcon type={type} className={className} />
}

export { ItemTypeIcon, TemaTypeIcon }
